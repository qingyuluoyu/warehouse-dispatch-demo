# 库房物流调度演示

[打开在线演示](https://qingyuluoyu.github.io/warehouse-dispatch-demo/)

选择商家或用户身份即可体验。先在商家端为待派车订单选车，再到用户端打开同一笔订单看进度。车次页可查看停靠顺序，收货地址页可查看对应订单。

订单、地址、金额和车牌都是模拟数据。状态保存在当前浏览器，各访客的体验互相独立。回到入口可重置样例。运行时只需要静态文件服务。

## 本地运行

使用 Node.js 22.12 或更新版本。

```bash
npm ci
npm test
npm run dev
```

执行 `npm run build` 将静态文件构建到 `docs/`。GitHub Pages 使用 `main` 分支的 `/docs` 目录。

本演示沿用仓配项目的业务流程。[原项目](https://github.com/Fankekeke/logistics_order_cos)

背景摄影由 Ryan Klaus 提供。[Pexels 原图](https://www.pexels.com/photo/low-angle-shot-of-boxes-standing-on-the-shelves-in-a-warehouse-27111449/) · [使用许可](https://www.pexels.com/license/)
