# Vercel environment-variable checklist

Configure these variables for the **backend** service in Vercel before deploying.

- [ ] `MONGODB_URI` — production MongoDB connection string. This is required for persistence.
- [ ] `JWT_SECRET` — a high-entropy secret used to sign authentication tokens. Do not use the development default.
- [ ] `CORS_ORIGIN` — the public frontend origin, for example `https://your-project.vercel.app`.

Vercel sets the following backend value through the `ml_service` service binding in `vercel.json`; do not set it manually.

- [x] `ML_SERVICE_URL` — injected as the internal URL of the `ml_service` service.

These backend variables are optional because the application provides defaults. Set them only when a different production value is required.

- [ ] `ML_REQUEST_TIMEOUT_MS` — request timeout for ML inference. Default: `5000`.
- [ ] `JWT_EXPIRES_IN` — token lifetime. Default: `1h`.
- [ ] `BCRYPT_SALT_ROUNDS` — password hashing cost. Default: `10`.

The ML service can use the following optional variables when model artifacts or runtime settings differ from the repository defaults.

- [ ] `ENVIRONMENT` — recommended value: `production`.
- [ ] `MODELS_DIR` — directory containing model artifacts. Default: `models/saved`.
- [ ] `DONOR_MODEL_FILE` — donor model filename. Default: `donor_return_random_forest_v2.joblib`.
- [ ] `DEMAND_MODEL_FILE` — demand model filename. Default: `demand_forecast_xgboost_v1.joblib`.
- [ ] `ML_PORT` and `ML_HOST` — local runtime settings; Vercel manages request routing and normally does not need these values.

## Before deployment

- [ ] In Vercel project settings, set the framework to **Services** so the `services` block is built as a multi-service project.
- [ ] The required backend variables are configured for each intended environment: Production, Preview, and Development.
- [ ] The model artifacts named above are committed under `models/saved/`, or the ML service variables point to their available location.
- [ ] `CORS_ORIGIN` exactly matches the deployed frontend origin, without a trailing path.
- [ ] No secrets are committed to the repository or placed in frontend variables.
