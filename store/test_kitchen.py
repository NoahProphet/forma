import os
import runpy
from copy import deepcopy
from itertools import product
from pathlib import Path
from unittest.mock import patch

from django.conf import settings
from django.test import TestCase, override_settings
from django.urls import reverse

from .kitchen import _recipe, kitchen_scene
from .models import Category, Finish, Product, Variant


class KitchenDeploymentTests(TestCase):
    def test_production_home_includes_the_bundled_kitchen_by_default(self):
        with patch.dict(os.environ, {"DJANGO_DEBUG": "0", "DJANGO_SECRET_KEY": "test-only"}):
            os.environ.pop("FORMA_KITCHEN_MODE", None)
            config = runpy.run_path(str(settings.BASE_DIR / "forma" / "settings.py"))
        with self.settings(DEBUG=config["DEBUG"], KITCHEN_MODE=config["KITCHEN_MODE"]):
            response = self.client.get(reverse("home"), secure=True)
            self.assertContains(response, 'id="home-03"')
            self.assertNotContains(response, "محصولات فرضی")
            self.assertContains(response, 'data-room="rasht-bath"')
            self.assertContains(response, f'href="{reverse("shop")}"')


    @override_settings(KITCHEN_MODE="showroom", DEMO_SHOP=False)
    def test_curated_models_only_link_to_published_catalog_entries(self):
        def oven():
            return kitchen_scene()["rooms"][0]["slots"]["oven"]["models"][0]

        option = oven()
        self.assertIsNone(option["url"])
        category = Category.objects.create(slug="kitchen", name="آشپزخانه")
        item = Product.objects.create(slug=option["slug"], name=option["name"], category=category)
        self.assertEqual(oven()["url"], item.get_absolute_url())
        self.assertEqual(self.client.get(oven()["url"]).status_code, 200)
        item.active = False
        item.save()
        self.assertIsNone(oven()["url"])

    @override_settings(KITCHEN_MODE="showroom")
    def test_studio_registry(self):
        scene = kitchen_scene()
        root = settings.BASE_DIR / "static" / "studio"
        for key, slot in scene["studio"].items():
            models = slot["models"]
            self.assertEqual(len(models), len({m["id"] for m in models}))
            for model in models:
                thumb = model.get("thumbnail", f"previews/{model['id']}.jpg")
                self.assertTrue((root / thumb).is_file(), thumb)
                if model.get("asset"):
                    self.assertTrue((root / model["asset"]).is_file())
                if model.get("preview"):
                    self.assertFalse(model.get("url"))
                    self.assertFalse(model.get("slug"))
                else:
                    self.assertTrue(model["slug"])
                if "base" in model:
                    original = scene["rooms"][0 if slot.get("kitchen") else 1]["slots"][slot.get("kitchen", key)]["models"][model["base"]]
                    self.assertEqual(model["slug"], original["slug"])

    @override_settings(KITCHEN_MODE="showroom")
    def test_showroom_assets(self):
        kitchen, bath = kitchen_scene()["rooms"]
        self.assertEqual(set(kitchen["slots"]), {"hob", "oven", "sink", "tap"})
        self.assertEqual(set(bath["slots"]), {"vanity", "shower", "plate"})
        for room in (kitchen, bath):
            root = settings.BASE_DIR / "static" / "kitchens" / room["id"]
            for size in ("large", "small"):
                self.assertTrue((root / f"A-{size}.webp").is_file())
            for key, slot in room["slots"].items():
                for index, model in enumerate(slot["models"]):
                    self.assertTrue(model["slug"] and model["description"])
                    self.assertTrue((root / f"{key}{index}.webp").is_file())
                    if index:
                        self.assertTrue(slot["patch"] and (root / f"{key}.webp").is_file())


@override_settings(KITCHEN_MODE="demo")
class KitchenTests(TestCase):
    def test_render_inventory_and_read_only_links(self):
        scene = kitchen_scene()
        root = Path(settings.BASE_DIR)/"static"/"kitchens"/scene["id"]
        for key, slot in scene["slots"].items():
            for model in slot["models"]:
                for variant in model["variants"]:
                    self.assertTrue((root/variant["thumb"].split("/")[-1]).is_file())
                    page = self.client.get(variant["url"])
                    self.assertContains(page,variant["availability"])
                    self.assertContains(page,variant["name"])
                    self.assertNotContains(page,'name="operation"')
                    for view in scene["views"].values():
                        self.assertIn(model["id"]+"."+variant["id"],view["hits"][key])
        for camera in scene["views"]:
            for size in ("small","large"):
                self.assertTrue((root/f"{camera}-{size}.webp").is_file())
            for group, keys in scene["groups"].items():
                options = [[v["index"] for m in scene["slots"][k]["models"] for v in m["variants"]] for k in keys]
                for indices in product(*options):
                    if any(indices):
                        name = "-".join(map(str,indices))
                        self.assertTrue((root/f"{camera}-{group}-{name}.webp").is_file())

    def test_demo_gating(self):
        url = reverse("kitchen-demo",args=["hood","bell"])
        self.assertEqual(self.client.get(url,{"finish":"missing"}).status_code,404)
        with override_settings(KITCHEN_MODE="off"):
            self.assertNotContains(self.client.get("/"),'id="kitchen-data"')
            self.assertEqual(self.client.get(url).status_code,404)

    @override_settings(KITCHEN_MODE="catalog")
    def test_live_binding_tracks_publication_and_stock(self):
        recipe = deepcopy(_recipe(settings.KITCHEN_SCENE))
        recipe["slots"]["faucet"]["models"][0]["variants"][0]["sku"] = "TEST-TAP"
        category = Category.objects.create(name="آشپزخانه",slug="kitchen")
        item = Product.objects.create(name="شیر آزمایشی",slug="test-tap",category=category)
        finish = Finish.objects.create(name="طلایی",slug="gold")
        variant = Variant.objects.create(product=item,finish=finish,sku="TEST-TAP",stock=0)
        with patch("store.kitchen._recipe",return_value=recipe):
            def mapped():
                return kitchen_scene()["slots"]["faucet"]["models"][0]["variants"][0]
            self.assertEqual(mapped()["availability"],"ناموجود")
            self.assertEqual(mapped()["url"],item.get_absolute_url()+"?finish=gold")
            variant.stock = 4
            variant.save()
            self.assertEqual(mapped()["availability"],"موجود")
            item.is_demo = True
            item.save()
            self.assertIsNone(kitchen_scene())

