from django.contrib.auth import get_user_model
from django.test import Client, TestCase
from django.urls import reverse

from .models import Category, Finish, Inquiry, Order, Product, Variant


class ShowroomRequestTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        category = Category.objects.create(name="شیرآلات", slug="faucets")
        item = Product.objects.create(category=category, name="شیر تست", slug="fixture")
        finish = Finish.objects.create(name="کروم", slug="chrome")
        cls.variant = Variant.objects.create(product=item, finish=finish, sku="QA-CR", stock=2, price=150)

    def setUp(self):
        self.client = Client(enforce_csrf_checks=True)
        self.client.get(self.variant.product.get_absolute_url())
        self.csrf = self.client.cookies["csrftoken"].value

    def test_product_consultation_retains_finish_and_confirms_submission(self):
        url = reverse("contact") + "?kind=consult&product=fixture&finish=chrome"
        page = self.client.get(url)
        self.assertContains(page, self.variant.sku)
        self.assertContains(page, "kind=quote&amp;product=fixture&amp;finish=chrome")
        data = {"name": "مشتری", "phone": "۰۹۱۱۰۰۰۰۰۰۰", "message": "ابعاد این مدل چقدر است؟"}
        response = self.client.post(url, data, HTTP_X_CSRFTOKEN=self.csrf, follow=True)
        self.assertEqual(response.redirect_chain, [(url + "#confirmation", 302)])
        self.assertContains(response, 'id="confirmation"')
        inquiry = Inquiry.objects.get()
        self.assertEqual(inquiry.variant, self.variant)
        self.assertEqual(inquiry.kind, Inquiry.Kind.CONSULT)
        self.assertEqual(inquiry.message, data["message"])
        self.assertEqual(self.client.get(url.replace("chrome", "unknown")).status_code, 404)

    def test_basket_request_keeps_snapshot_and_validates_available_stock(self):
        cart_url = reverse("cart-change", args=[self.variant.pk])
        data = {"operation": "add", "quantity": "۲"}
        self.assertEqual(self.client.post(cart_url, data).status_code, 403)
        headers = {"HTTP_X_CSRFTOKEN": self.csrf, "HTTP_HX_REQUEST": "true"}
        self.assertEqual(self.client.post(cart_url, data, **headers).status_code, 200)
        self.assertEqual(self.client.post(cart_url, data, **headers).status_code, 422)
        contact = {"name": "بازدیدکننده", "phone": "۰۹۱۱۰۰۰۰۰۰۰"}
        checkout = reverse("checkout")
        result = self.client.post(checkout, contact, HTTP_X_CSRFTOKEN=self.csrf)
        self.assertRedirects(result, checkout)
        inquiry = Inquiry.objects.get(kind=Inquiry.Kind.BASKET)
        self.assertEqual(inquiry.basket[0]["sku"], self.variant.sku)
        self.assertEqual(inquiry.basket[0]["quantity"], 2)
        self.assertEqual(inquiry.basket[0]["unit_price_toman"], 150)
        self.assertEqual(inquiry.phone, "09110000000")
        self.assertContains(self.client.get(reverse("cart")), self.variant.sku)
        self.assertNotContains(Client().get(reverse("cart")), self.variant.sku)
        self.variant.stock = 0
        self.variant.save()
        self.assertRedirects(self.client.post(checkout, contact, HTTP_X_CSRFTOKEN=self.csrf), reverse("cart"))
        self.assertEqual(Inquiry.objects.count(), 1)

    def test_quote_keeps_selected_variant_and_visit_rejects_a_past_date(self):
        contact = reverse("contact")
        data = {"name": "بازدیدکننده", "phone": "۰۹۱۱۰۰۰۰۰۰۰"}
        headers = {"HTTP_X_CSRFTOKEN": self.csrf}
        result = self.client.post(contact + "?kind=visit", {**data, "preferred_date": "2001-01-01"}, **headers)
        self.assertContains(result, 'href="#id_preferred_date"')
        self.assertFalse(Inquiry.objects.exists())
        for kind in ("visit", "consult", "quote"):
            url = contact + "?kind=" + kind
            if kind == "quote":
                url += "&product=fixture&finish=chrome"
            self.assertEqual(self.client.post(url, data, **headers).status_code, 302)
        self.assertEqual(Inquiry.objects.get(kind="quote").variant, self.variant)
        self.assertEqual(Inquiry.objects.count(), 3)

    def test_staff_payment_preserves_price_and_is_idempotent(self):
        self.client.post(
            reverse("cart-change", args=[self.variant.pk]),
            {"operation": "add", "quantity": 1},
            HTTP_X_CSRFTOKEN=self.csrf,
        )
        for _ in range(2):
            self.client.post(
                reverse("checkout"), {"name": "خریدار", "phone": "09110000000"},
                HTTP_X_CSRFTOKEN=self.csrf,
            )
        order = Order.objects.get()
        self.variant.price = 999
        self.variant.save(update_fields=["price"])

        url = reverse("admin:store_order_verify", args=[order.pk])
        self.assertEqual(self.client.get(url).status_code, 302)
        staff = get_user_model().objects.create_superuser(username="manager")
        self.client.force_login(staff)
        self.assertContains(self.client.get(url), "تأیید پرداخت سفارش")
        csrf = self.client.cookies["csrftoken"].value
        self.assertContains(self.client.post(
            url, {"reference": "receipt-123", "amount": 999}, HTTP_X_CSRFTOKEN=csrf,
        ), "مبلغ پرداخت با مبلغ ثبت‌شده سفارش برابر نیست.")
        for _ in range(2):
            self.assertRedirects(self.client.post(
                url, {"reference": "receipt-123", "amount": 150}, HTTP_X_CSRFTOKEN=csrf,
            ), reverse("admin:store_order_change", args=[order.pk]))
        order.refresh_from_db()
        self.variant.refresh_from_db()
        self.assertEqual(order.items[0]["unit_price_toman"], 150)
        self.assertEqual(order.paid_toman, 150)
        self.assertEqual(order.verified_by, staff)
        self.assertEqual(self.variant.stock, 1)
