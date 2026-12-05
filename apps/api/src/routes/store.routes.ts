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
