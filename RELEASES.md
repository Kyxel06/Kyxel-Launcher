# Release publishing

Keep source code and documentation on the default branch. Publish compiled Windows installers separately:

1. Build and test the installer on Windows using `npm install` and `npm run dist`.
2. In GitHub, open **Releases → Draft a new release**.
3. Create a tag matching the application version (for example, `v0.3.3`).
4. Add release notes describing verified changes and known limitations.
5. Attach the generated installer from `release/` as a release asset.
6. Do not upload `.env` files, API keys, tokens, user data, `node_modules`, or debug logs.

Only describe features as complete when they have been implemented and tested.
