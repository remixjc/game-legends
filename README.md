# 传奇红名村

[进入红名村](https://remixjc.github.io/game-legends/) · [游戏中心](https://remixjc.github.io/games-nav/)

一款以校场 PK、出村刷怪打宝和红名惩罚为核心的复古浏览器动作 RPG。选择战士、法师或道士，从校场出发，去荒野和古墓刷怪，在红魔禁地挑战首领。拾取装备后可在行囊穿戴，回营地找药铺补给。罪恶达到 60 会成为红名，阵亡时会掉落物品或金币并进入地牢。

点击地面行走，点击目标后自动追击普攻，点击掉落拾取。桌面也支持 WASD 或方向键移动、战场内 Tab 切换目标、空格普攻、1 和 2 释放技能、3 和 4 喝药、E 拾取、R 回城、B 打开行囊。进度保存在当前浏览器。

选择「好友 PK」创建邀请，把链接或口令交给另一位玩家即可进入双人校场。联机使用 WebRTC 和 PeerJS Cloud 信令，取决于双方网络的直连条件。

## 本地运行

```sh
npm ci
npm run check
npm run build
npm run preview
```

预览在 http://127.0.0.1:4186/。GitHub Actions 将 `dist/` 部署至 Pages。

浏览器使用仓库中的 WebP 地图、角色、怪物和道具。原始概念 PNG 保存在工作目录的 `assets/`，不参与 Git 提交或网页构建；如持有原图，可用 `npm run art` 重新生成运行资源。素材清单见 [素材说明](docs/传奇红名村-素材包总文档.md)，界面布局见 [设计规范](docs/design-spec.md)。
