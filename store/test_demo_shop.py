from tempfile import TemporaryDirectory
from pathlib import Path

from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase, override_settings
from django.urls import reverse

from .models import Article, Category, Finish, Product, Project, Variant


@override_settings(DEBUG=False, DEMO_SHOP=True)
class HostedShopTests(TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.enterContext(self.settings(MEDIA_ROOT=Path(directory.name)))
        category = Category.objects.create(slug="kitchen", name="آشپزخانه")
        self.original = Product.objects.create(slug="sample-arc", name="SAMPLE 01", category=category)
        finish = Finish.objects.create(slug="black", name="مشکی")
        Variant.objects.create(product=self.original, finish=finish, sku="SAMPLE-01", stock=0)

    def test_seed_and_switch_catalogs_without_replacing_existing_products(self):
        for _ in range(2):
            call_command("seed_demo", verbosity=0)
        self.assertEqual(Product.objects.filter(is_demo=True).count(), 8)
        self.assertEqual(Variant.objects.filter(product__is_demo=True).count(), 11)
        self.assertFalse(Article.objects.exists())
        self.assertFalse(Project.objects.exists())
        self.assertEqual(Finish.objects.get(slug="black").name, "مشکی")
        self.assertEqual(self.original.variants.get().stock, 0)
        listing = self.client.get(reverse("shop"))
        self.assertContains(listing, "data-price-range")
        self.assertContains(listing, "data-shop-buy")
        self.assertContains(listing, "ARC 01")
        self.assertNotContains(listing, "SAMPLE 01")
        self.assertRedirects(self.client.get("/product/sample-arc/?finish=black"), "/product/arc/?finish=black")
        self.assertContains(self.client.get("/product/arc/?finish=black"), "ARC-01-BK")
        filtered = self.client.get("/shop/?finish=black&stock=yes", HTTP_HX_REQUEST="true")
        self.assertContains(filtered, "مشکی مات")
        variant = Variant.objects.get(sku="ARC-01-BK")
        self.assertTrue(Path(variant.image.path).is_file())
        self.client.post(reverse("cart-change", args=[variant.pk]), {"operation": "add", "quantity": 1})
        self.assertContains(self.client.get(reverse("cart")), variant.sku)
        with self.settings(DEMO_SHOP=False):
            self.assertContains(self.client.get(reverse("shop")), "SAMPLE 01")
            self.assertNotContains(self.client.get(reverse("cart")), variant.sku)
            self.assertEqual(self.client.get("/product/arc/").status_code, 404)
            with self.assertRaises(CommandError):
                call_command("seed_demo")

    def test_conflicting_product_aborts_import(self):
        Product.objects.create(slug="edge", name="Existing sink", category=self.original.category)
        with self.assertRaises(CommandError):
            call_command("seed_demo")
        self.assertFalse(Product.objects.filter(is_demo=True).exists())
