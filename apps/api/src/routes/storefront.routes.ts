import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import * as storefront from "../controllers/storefront.controller.js";

// Unauthenticated: mounted before the session middleware. Read endpoints are cheap
// and cached by the client; order creation gets its own tighter limit.
export const publicStorefront = Router();

publicStorefront.get("/storefront/store", storefront.handleGetStorefrontStore);
publicStorefront.get("/storefront/categories", storefront.handleGetStorefrontCategories);
publicStorefront.get("/storefront/products", storefront.handleGetStorefrontProducts);
publicStorefront.get("/storefront/products/:slug", storefront.handleGetStorefrontProduct);
publicStorefront.get("/storefront/pages/:slug", storefront.handleGetStorefrontPage);
publicStorefront.get("/storefront/sitemap", storefront.handleGetStorefrontSitemap);
publicStorefront.get(
  "/storefront/orders/:number",
  rateLimit({ windowMs: 600000, limit: 20, standardHeaders: "draft-8", legacyHeaders: false }),
  storefront.handleGetStorefrontOrder,
);
publicStorefront.post(
  "/storefront/orders",
  rateLimit({
    windowMs: 600000,
    limit: 12,
    standardHeaders: "draft-8",
    legacyHeaders: false,
  }),
  storefront.handlePostStorefrontOrder,
);
