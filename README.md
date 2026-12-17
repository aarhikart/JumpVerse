# Starlight Hop — 3D Endless Tile Runner

A 3D endless tile-hopping runner built with **HTML5, Tailwind CSS, JavaScript, Three.js**, and **CrazyGames HTML5 SDK v3**.

## Development

```bash
npm install
npm run dev
```

## Production Build & CrazyGames Upload

```bash
npm run build
```

This generates a self-contained `dist/` folder (~620 KB total) with relative asset paths (`base: './'`) and CrazyGames SDK v3 integration (`init`, `loadingStart`, `loadingStop`, `gameplayStart`, `gameplayStop`, `happytime`).

To create a ZIP for the CrazyGames Developer Portal, compress the **contents** of `dist/` (so `index.html` is at the root of the ZIP archive):

```powershell
Compress-Archive -Path .\dist\* -DestinationPath .\starlight-hop-crazygames.zip -Force
```
