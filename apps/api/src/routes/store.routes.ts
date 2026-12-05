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
