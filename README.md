# 库房物流调度演示

[打开 GitHub 演示](https://qingyuluoyu.github.io/warehouse-dispatch-demo/)

## 跨设备演示

1. 在电脑上选择「创建共享演示」。在商家工作台的「邀请司机和用户」复制两类链接，用手机打开司机链接，用另一个浏览器或标签页打开用户链接。
2. 商家从「导入订单」载入示例 CSV 并确认。为 PILOT-001 分配车辆。司机端打开时会自动收到待发车次，用户可在「我的订单」打开同一订单。
3. 司机确认发车，再确认签收。用户端和商家端同步更新状态。
4. 给 PILOT-002 派车并发车，在手机端上报「收货人不在」。商家在「异常待改派」选择另一辆车。新车发车并签收后，原车次仍保留异常原因和改派记录。

每场从创建起保留 24 小时。司机和用户各有专用邀请链接，请勿把链接贴到公开材料里。页面打开时约每两秒检查更新，手机回到页面会重新连接。录入请使用演示订单、模拟地址和样例商品。首页仍提供单机体验，可单独重置本机样例。

## 本地验证与发布

使用 Node.js 24 或更新版本。

~~~powershell
npm ci
npm test
$env:VITE_DEMO_SYNC_ORIGIN = 'http://127.0.0.1:8787'
npm run build
node sync/preview.mjs
~~~

本地预览在 http://127.0.0.1:8787/ 运行，使用内存 SQLite 和同一套同步接口。关闭预览后，本地共享场次随进程结束。

GitHub Pages 从 main 分支的 docs 目录发布前端。正式构建前清除本地环境变量，使用源代码中的同步接口地址。sync/handler.js 提供场次隔离、角色操作权限和状态版本校验。sync/drizzle 保存同步服务的 SQLite/D1 迁移，sync/build.mjs 用于构建独立部署的 Worker。共享场次可以查看至到期，服务端在创建新场次时清理到期记录。

本演示沿用仓配项目的业务流程。[原项目](https://github.com/Fankekeke/logistics_order_cos)

背景摄影由 Ryan Klaus 提供。[Pexels 原图](https://www.pexels.com/photo/low-angle-shot-of-boxes-standing-on-the-shelves-in-a-warehouse-27111449/) · [使用许可](https://www.pexels.com/license/)
