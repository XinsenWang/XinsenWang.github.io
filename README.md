# Xinsen WANG (汪鑫森) — Academic Homepage & Architectural Portfolio

Personal academic homepage and architectural portfolio for **Xinsen Wang**, built with a clean monochrome + International Klein Blue (`#002FA7`) aesthetic, pure sans-serif typography, instant EN/ZH bilingual switching, and a curated 40-plate architectural exhibition gallery.

## Live URL (GitHub Pages)
Once deployed, your homepage will be live at:
**`https://xinsenwang.github.io/`**

## Quick Local Preview
Run any static server in this folder, for example:
```bash
python -m http.server 8000
```
Then open `http://localhost:8000` in your browser.

## Free Deployment on GitHub Pages (Step-by-Step)

1. Log in to GitHub as **`XinsenWang`** and create a new **Public** repository named exactly:
   `XinsenWang.github.io`
2. Open PowerShell / Terminal in this folder (`F:\desktop\个人主页\XinsenWang.github.io`) and run:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: academic homepage and architectural portfolio"
   git branch -M main
   git remote add origin https://github.com/XinsenWang/XinsenWang.github.io.git
   git push -u origin main
   ```
3. Go to your repository on GitHub → **Settings** → **Pages** → under **Build and deployment**, select **Deploy from a branch**, choose **`main`** / **`/ (root)`**, and click **Save**.
4. Wait 1–2 minutes, then visit `https://xinsenwang.github.io/`!
