# Privacy Policy — Kyxel Launcher

**Last updated:** December 21, 2026

## 1. Introduction

Kyxel Launcher is an independent Minecraft Java Edition launcher for Windows 10 and Windows 11. User privacy is a priority. The application is designed not to collect personal usage data or track users.

## 2. Data Collection and Telemetry

Kyxel Launcher does not intentionally collect or transmit usage analytics, telemetry, browsing activity, behavioral profiles, advertising identifiers or location information for tracking. No analytics or advertising tracking service is intentionally integrated.

## 3. Microsoft Authentication

Kyxel Launcher uses Microsoft authentication and may communicate with Xbox Live and Minecraft Services to verify access to Minecraft Java Edition. The launcher does not ask users to enter their Microsoft password into the application. Authentication is performed through Microsoft's sign-in flow.

Authentication tokens and cache data are intended to be stored locally using Electron `safeStorage` when the operating system provides secure storage. If secure storage is unavailable, the application should not store sensitive credentials.

Microsoft and Xbox process information according to their own privacy terms.

## 4. Local Data

Depending on features used, Kyxel Launcher may store locally:
- Authentication cache and Minecraft session tokens.
- Minecraft profiles and game configuration.
- Installed mods and imported files.
- User preferences.
- A user-provided CurseForge API key.

This information is used to provide launcher functionality. It is not intentionally sent to the project developer.

## 5. Third-Party Services

When users request related functionality, the application may contact:
- Microsoft identity services.
- Xbox Live and Minecraft Services.
- Mojang-hosted Minecraft version and asset services.
- Modrinth.
- CurseForge.

Those providers may receive technical request information, such as IP address and request metadata, as part of providing their services. Their own privacy policies apply.

## 6. API Credentials

A CurseForge API key is supplied by the user and is intended to be stored locally using Electron `safeStorage`. Users should not share the key or publish it in the repository. Modrinth public catalog searches do not require a private API key.

## 7. Data Sharing

Kyxel Launcher does not sell user information or share it for advertising or analytics. Requests to third-party services occur when needed for a feature the user invokes.

## 8. Data Deletion

Users can disconnect their Microsoft account from the launcher. They may also remove local application data from the application's user-data directory. Uninstalling the application may not automatically delete that directory. Data retained by third-party providers is governed by those providers' policies.

## 9. Changes and Contact

This policy may be updated when the application or its data practices change.

**Project:** Kyxel Launcher  
**Developer:** Kyxel06 
**Repository:** https://github.com/Kyxel06/Kyxel-Launcher
