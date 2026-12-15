---
description: 借助一个小型本地示例，排查 VueFire 中的空结果、读取被拒绝、登录问题以及激活问题。
---

# VueFire 故障排查 %{#Troubleshoot-VueFire}%

先从一个小组件和一条已知的记录开始。在修改规则或凭据之前，请先使用[本地模拟器](/zh/cookbook/prototyping.md)或测试项目复现问题。

## 列表为空 %{#A-list-is-empty}%

1. 首先检查 `pending` 和 `error`。空数组可能意味着首次读取仍在进行，也可能是访问被拒绝了。请参阅[加载状态](/zh/cookbook/loading-state.md)。
2. 核对项目 ID 和数据库。名为 `todos` 的 Firestore 集合与名为 `todos` 的 Realtime Database 路径是两个不同的数据源。
3. 将查询与一条你有权读取的记录进行比较。针对 `false` 的布尔筛选会排除字符串 `"false"` 以及缺失该字段的记录。请检查 Firebase 错误中提到的必需索引。

## 写入的数据消失了 %{#A-write-disappears}%

修改 Vue ref 并不会把数据保存到 Firebase。请使用 [SDK 写入操作](./writing-data.md)并 await 它的 promise。被拒绝的写入可能会短暂地出现在本地监听器中，随后被 Firebase 回滚。请将写入错误与读取错误分开处理。

## 导航后仍显示上一个文档 %{#Navigation-shows-the-previous-document}%

只创建一次文档引用，会固定住当时的路由参数。请向绑定传入一个计算属性 ref 或 getter，以便它重新订阅。在 ID 可用之前返回 `null`。请参阅[切换订阅](./realtime-data.md#Switch-subscriptions)。

## 重新加载后身份验证状态丢失 %{#Authentication-is-missing-on-reload}%

请在首次导航之前安装 `VueFireAuth()`。在决定是否重定向之前，先等待 `getCurrentUser()`。服务器无法读取浏览器本地的 Auth 状态。对于 Nuxt，请检查[会话 cookie](/zh/nuxt/auth.md#Session-Cookie)。

## 服务端 HTML 与浏览器不一致 %{#Server-HTML-differs-from-the-browser}%

请检查每个请求是否拥有自己的 Vue 应用、客户端是否在挂载之前恢复了状态，以及查询是否使用了[不同的 SSR 键](./ssr.md#Manual-SSR-keys)。不要把私有数据放在共享的模块级 ref 中。

## 文件无法下载 %{#A-file-does-not-download}%

请核对 `storageBucket`、对象路径（包括大小写）以及用户的读取权限。如果你在应用之外替换了该对象，请在 [URL 绑定](./storage.md#Downloading-Files)上调用 `refresh()`。

## 报告可复现的问题 %{#Report-a-reproducible-problem}%

请提供 Vue、VueFire、Firebase 以及 Nuxt（如果使用）的版本、能够演示问题的最小组件、渲染模式和预期结果。在[提交 issue](https://github.com/vuejs/vuefire/issues) 之前，请删除私有数据、令牌和服务账号凭据。
