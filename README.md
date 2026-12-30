# 库房物流调度演示

[打开在线演示](https://qingyuluoyu.github.io/warehouse-dispatch-demo/)

选择商家、司机或用户身份即可体验。同一个浏览器内的三个身份共享模拟订单和履约记录。

## 试点演示流程

1. 商家进入「导入订单」，载入示例 CSV 并确认。`PILOT-001` 展示一笔订单包含多种商品。相同记录再次导入会跳过，内容冲突可看到具体行。
2. 为 `PILOT-001` 选车，订单进入「待发车」。进入司机端确认发车后再确认签收，用户端可查看履约记录。
3. 给 `PILOT-002` 派车并发车。司机上报异常，商家将订单改派到另一辆车。新车重新发车、签收，原车次保留异常和改派记录。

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
