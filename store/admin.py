from django import forms
from django.contrib import admin
from django.core.exceptions import PermissionDenied
from django.shortcuts import get_object_or_404, redirect
from django.template.response import TemplateResponse
from django.urls import path, reverse
from django.utils import timezone
from django.utils.html import format_html

from .cart import BasketError
from .models import Article, Brand, Category, Finish, Inquiry, Order, Product, Project, ProjectImage, Variant, VariantImage
from .orders import verify_payment

admin.site.site_header = "مدیریت شوروم فرما"
admin.site.site_title = "پنل فرما"
admin.site.index_title = "مدیریت فروشگاه و پروژه‌ها"


class VariantInline(admin.TabularInline):
    model = Variant
    extra = 0
    show_change_link = True


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = ("name", "model", "category", "brand", "active", "featured", "is_demo")
    list_filter = ("category", "brand", "active", "featured", "is_demo")
    search_fields = ("name", "model", "variants__sku")
    inlines = [VariantInline]


class VariantImageInline(admin.TabularInline):
    model = VariantImage
    extra = 0


@admin.register(Variant)
class VariantAdmin(admin.ModelAdmin):
    list_display = ("sku", "product", "finish", "price", "stock")
    search_fields = ("sku", "product__name")
    inlines = [VariantImageInline]


class ProjectImageInline(admin.TabularInline):
    model = ProjectImage
    extra = 0


@admin.register(Project)
class ProjectAdmin(admin.ModelAdmin):
    list_display = ("title", "published", "is_demo")
    filter_horizontal = ("products",)
    inlines = [ProjectImageInline]


@admin.register(Inquiry)
class InquiryAdmin(admin.ModelAdmin):
    list_display = ("id", "kind", "name", "phone", "created", "handled")
    list_filter = ("kind", "handled")
    search_fields = ("name", "phone", "message")
    readonly_fields = ("created", "kind", "name", "phone", "message", "preferred_date", "variant", "basket")


admin.site.register([Article, Brand, Category, Finish])


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = ("id", "inquiry", "total_toman", "paid_at", "cancelled_at")
    search_fields = ("=id", "inquiry__name", "inquiry__phone", "payment_reference")
    fields = (
        "inquiry", "items", "total_toman", "payment_reference", "paid_toman",
        "paid_at", "verified_by", "cancelled_at", "payment_link",
    )
    readonly_fields = fields
    actions = ["cancel_pending"]

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    @admin.action(description="لغو سفارش‌های در انتظار پرداخت")
    def cancel_pending(self, request, queryset):
        count = queryset.filter(paid_at__isnull=True, cancelled_at__isnull=True).update(
            cancelled_at=timezone.now()
        )
        self.message_user(request, f"{count} سفارش لغو شد.")

    @admin.display(description="تأیید پرداخت")
    def payment_link(self, obj):
        if obj.paid_at or obj.cancelled_at:
            return "—"
        url = reverse("admin:store_order_verify", args=[obj.pk])
        return format_html('<a href="{}">بررسی و تأیید پرداخت</a>', url)

    def get_urls(self):
        return [
            path("<int:order_id>/verify/", self.admin_site.admin_view(self.payment_view),
                 name="store_order_verify"),
            *super().get_urls(),
        ]

    def payment_view(self, request, order_id):
        order = get_object_or_404(Order, pk=order_id)
        if not self.has_change_permission(request, order):
            raise PermissionDenied
        form = PaymentVerificationForm(request.POST if request.method == "POST" else None)
        if form.is_valid():
            try:
                verify_payment(order.pk, staff=request.user, **form.cleaned_data)
            except BasketError as exc:
                form.add_error(None, str(exc))
            else:
                self.message_user(request, "پرداخت تأیید شد.")
                return redirect("admin:store_order_change", order.pk)
        return TemplateResponse(request, "admin/store/order/verify.html", {
            **self.admin_site.each_context(request),
            "title": "تأیید پرداخت سفارش",
            "order": order,
            "form": form,
        })


class PaymentVerificationForm(forms.Form):
    reference = forms.CharField(label="شناسه یکتای تراکنش", max_length=100)
    amount = forms.IntegerField(label="مبلغ واریزشده (تومان)", min_value=0)
