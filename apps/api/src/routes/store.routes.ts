import { Router } from "express";
import { requirePermission as can } from "../middleware/auth.js";
import * as products from "../controllers/store-products.controller.js";

export const storeRouter = Router();

storeRouter.get("/store/products", can("store.products.manage"), products.handleGetStoreProducts);
storeRouter.post("/store/products/bulk-visibility", can("store.products.manage"), products.handleBulkStoreVisibility);
storeRouter.get("/store/products/:id", can("store.products.manage"), products.handleGetStoreProduct);
storeRouter.patch("/store/products/:id", can("store.products.manage"), products.handlePatchStoreProduct);
storeRouter.post("/store/products/:id/images", can("store.products.manage"), products.handlePostStoreProductImage);
storeRouter.put("/store/products/:id/images/order", can("store.products.manage"), products.handlePutStoreProductImageOrder);
storeRouter.patch("/store/products/:id/images/:imageId", can("store.products.manage"), products.handlePatchStoreProductImage);
storeRouter.delete("/store/products/:id/images/:imageId", can("store.products.manage"), products.handleDeleteStoreProductImage);

import * as orders from "../controllers/store-orders.controller.js";

storeRouter.get("/store/orders", can("store.orders.view"), orders.handleGetStoreOrders);
storeRouter.get("/store/orders/:id", can("store.orders.view"), orders.handleGetStoreOrder);
storeRouter.patch("/store/orders/:id/status", can("store.orders.manage"), orders.handlePatchStoreOrderStatus);
storeRouter.post("/store/orders/:id/convert", can("store.orders.manage"), can("sales.create"), orders.handleConvertStoreOrder);
storeRouter.post("/store/orders/:id/cancel", can("store.orders.manage"), orders.handleCancelStoreOrder);

import * as settings from "../controllers/store-settings.controller.js";

storeRouter.get("/store/shipping-zones", can("store.settings.manage"), settings.handleGetShippingZones);
storeRouter.post("/store/shipping-zones", can("store.settings.manage"), settings.handlePostShippingZone);
storeRouter.patch("/store/shipping-zones/:id", can("store.settings.manage"), settings.handlePatchShippingZone);
storeRouter.delete("/store/shipping-zones/:id", can("store.settings.manage"), settings.handleDeleteShippingZone);
storeRouter.get("/store/warehouses", can("store.orders.view"), settings.handleGetStoreWarehouses);
storeRouter.get("/store/settings", can("store.settings.manage"), settings.handleGetStoreSettings);
storeRouter.put("/store/settings", can("store.settings.manage"), settings.handlePutStoreSettings);

import * as reports from "../controllers/store-reports.controller.js";

import * as pages from "../controllers/store-pages.controller.js";

storeRouter.get("/store/pages", can("store.settings.manage"), pages.handleGetStorePages);
storeRouter.patch("/store/pages/:slug", can("store.settings.manage"), pages.handlePatchStorePage);
storeRouter.post("/store/pages/:slug/sections", can("store.settings.manage"), pages.handlePostStorePageSection);
storeRouter.patch("/store/pages/:slug/sections/:sectionId", can("store.settings.manage"), pages.handlePatchStorePageSection);
storeRouter.delete("/store/pages/:slug/sections/:sectionId", can("store.settings.manage"), pages.handleDeleteStorePageSection);
storeRouter.put("/store/pages/:slug/sections/order", can("store.settings.manage"), pages.handlePutStorePageSectionOrder);

storeRouter.get("/store/reports", can("store.reports.view"), reports.handleGetStoreReports);
