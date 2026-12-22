# Inkblock 官网（inkblock.uk）

用 [Astro](https://astro.build) 搭建，构建后输出纯静态文件，不需要服务器。

## 常用命令

```powershell
npm install        # 第一次使用，或换电脑后安装依赖
npm run dev        # 本地预览：http://localhost:4321，改代码会自动刷新
npm run build      # 生成上线用的静态文件，输出到 dist/
```

网站用 GitHub Pages 托管：把改动推送到 GitHub 的 `main` 分支，`.github/workflows/deploy.yml` 会自动构建并发布，一两分钟后生效。`public/CNAME` 里是网站域名 inkblock.uk，不要删。

## 要改的地方

| 内容 | 文件 |
|---|---|
| 公司名称、联系邮箱 | `src/site.ts` |
| 主页文字 | `src/pages/index.astro` |
| 隐私政策 | `src/pages/privacy.astro` |
| 顶部导航 | `src/components/Header.astro` |
| 颜色、字体等全站样式 | `src/styles/global.css` |
| 需要原样放在网站根目录的文件（如 `app-ads.txt`） | `public/` |

## 以后加游戏页

1. 新建 `src/pages/games/index.astro`（游戏列表，网址 `/games/`），每个游戏可以再建一个页面，比如 `src/pages/games/stamp.astro`（网址 `/games/stamp/`）。页面用 `src/layouts/Base.astro` 套上统一的页头页脚。
2. 在 `src/components/Header.astro` 的 `links` 里加一项 `{ href: '/games/', label: 'Games' }`。
