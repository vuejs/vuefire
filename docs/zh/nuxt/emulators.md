---
description: 将 Nuxt VueFire 连接到 Firebase Local Emulator Suite，在本地测试身份验证、数据和安全规则。
---

# 本地模拟器 %{#Local-emulators}%

使用 Firebase Local Emulator Suite 来试用登录、编辑测试数据并演练安全规则。Nuxt VueFire 会在模块初始化期间发现正在运行的服务，但它不会启动模拟器。

## 先启动 Firebase %{#Start-Firebase-first}%

1. [安装 Firebase CLI 以及模拟器的前置依赖](https://firebase.google.com/docs/emulator-suite/install_and_configure)。在你的项目中运行 `firebase init emulators`，并选择需要的服务。为你打算读写的数据配置本地规则。
2. 为 CLI 和 `vuefire.config.projectId` 使用同一个演示项目 ID，例如 `demo-vuefire`。这样可以让练习与线上项目的数据相互隔离。测试相应服务时，请设置 `databaseURL` 和 `storageBucket`。
3. 在一个终端中启动所选的模拟器。从命令中移除不需要的服务。

```sh
firebase emulators:start --project demo-vuefire --only auth,firestore,database,storage
```

当 CLI 报告模拟器已就绪后，在第二个终端中启动 Nuxt。

```sh
npm run dev
```

在 Nuxt 日志中查找 `Enabling firestore emulator` 及类似的信息。在写入数据之前，请确认项目和端口无误。在模拟器界面（Emulator UI）中，向 `todos` 添加一个文档，将 `text` 设置为 `Buy milk`，`done` 设置为 `false`。[筛选后的列表](./realtime-data.md#Filter-a-Firestore-collection)应该会随之更新。

## 发现机制的工作原理 %{#How-discovery-works}%

在开发期间，该模块会通过 `http://127.0.0.1:4400/emulators` 向 Emulator Hub 查询 Auth、Firestore、Realtime Database、Functions 和 Storage 的情况，并连接到 Hub 报告的服务。若要使用 Auth 组合式函数，你仍然需要[启用 Auth](./auth.md)。

如果使用了[会话 cookie](./auth.md#Session-Cookie) 且没有 Admin 凭据，还需要将 `vuefire.admin.options.projectId` 设置为模拟器的项目 ID，例如 `demo-vuefire`。否则，服务器可能无法验证会话 cookie，从而把已登录的用户渲染为未登录状态。

如果无法连接到 Hub，应用可能会回退到所配置的 Firebase 服务。如果你在 Nuxt 加载之后才启动或更改模拟器，请重启 Nuxt。如果缺少某个服务，请检查 Hub 的响应。仅有 `firebase.json` 文件并不会让 SDK 连接到模拟器。

如果 Hub 位于其他主机上，请将 `vuefire.emulators.host` 设置为它的主机名。浏览器和服务器都必须能够访问 Hub 报告的服务地址。如果要关闭自动连接，请将 `vuefire.emulators` 设置为 `false`。

## 生产模式测试 %{#Production-mode-tests}%

如果要对生产构建进行隔离测试，请在构建之前设置 `VUEFIRE_EMULATORS=true`，并在整个测试过程中保持模拟器运行。例如，在安装了 Firebase CLI 的 POSIX shell 中：

```sh
firebase emulators:exec --project demo-vuefire --only firestore \
  "VUEFIRE_EMULATORS=true npm run build"
```

这条命令会在构建完成后停止模拟器。如果要测试正在运行的服务器，请在 `emulators:exec` 中同时运行构建脚本和测试脚本。只有精确的字符串 `true` 才会启用该功能。显式设置的 `emulators: false` 优先级更高。部署之前，请在不带该标志的情况下重新构建。

关于端口覆盖，请参阅[环境变量](./environment-variables.md#Debugging-utilities)；关于本地开发，请参阅 [App Check](./app-check.md#Debug-Tokens)。
