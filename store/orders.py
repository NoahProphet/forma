from django.db import IntegrityError, transaction
from django.utils import timezone

from .cart import BasketError, allowed_quantity, basket_lines, basket_snapshot
from .models import Inquiry, Order, Variant


@transaction.atomic
def create_order(request, inquiry):
    lines = list(basket_lines(request).select_for_update(of=("self",)))
    if not lines:
        raise BasketError("سبد خرید خالی است.")
    basket = lines[0].basket
    if Order.objects.filter(basket_key=basket, paid_at__isnull=True, cancelled_at__isnull=True).exists():
        raise BasketError("برای این سبد سفارش در انتظار پرداخت ثبت شده است.")
    variants = lock_variants(line.variant_id for line in lines)
    for line in lines:
        variant = variants[line.variant_id]
        if not allowed_quantity(variant, line.quantity) or not variant.product.active:
            raise BasketError("موجودی یا قیمت کالا تغییر کرده است. سبد خرید را بررسی کنید.")
        line.variant = variant
    inquiry.kind = Inquiry.Kind.BASKET
    inquiry.basket = basket_snapshot(lines)
    inquiry.save()
    items = [
        {**item, "variant_id": line.variant_id}
        for line, item in zip(lines, inquiry.basket, strict=True)
    ]
    return Order.objects.create(
        inquiry=inquiry, basket_key=basket, items=items,
        total_toman=sum(item["quantity"] * item["unit_price_toman"] for item in items),
    )


def lock_variants(ids):
    return {
        variant.pk: variant
        for variant in Variant.objects.select_for_update().filter(pk__in=ids).order_by("pk")
    }


@transaction.atomic
def verify_payment(order_id, *, reference, amount, staff):
    order = Order.objects.select_for_update().get(pk=order_id)
    if order.cancelled_at:
        raise BasketError("این سفارش لغو شده است.")
    if order.paid_at:
        if order.payment_reference == reference and order.paid_toman == amount:
            return
        raise BasketError("پرداخت این سفارش قبلاً تأیید شده است.")
    if amount != order.total_toman:
        raise BasketError("مبلغ پرداخت با مبلغ ثبت‌شده سفارش برابر نیست.")
    variants = lock_variants(item["variant_id"] for item in order.items)
    for item in order.items:
        variant = variants.get(item["variant_id"])
        if variant is None or variant.stock is None or variant.stock < item["quantity"]:
            raise BasketError("موجودی برای تکمیل سفارش کافی نیست.")
        variant.stock -= item["quantity"]
        variant.save(update_fields=["stock"])
    order.payment_reference = reference
    order.paid_toman = amount
    order.paid_at = timezone.now()
    order.verified_by = staff
    try:
        order.save(update_fields=["payment_reference", "paid_toman", "paid_at", "verified_by"])
    except IntegrityError as exc:
        raise BasketError("این شناسه پرداخت قبلاً ثبت شده است.") from exc
