---
description: 使用演示项目运行 Firestore 和 Realtime Database 模拟器，并连接一个使用 Vite 的 Vue 3 应用。
---

# 在 Vue 中使用 Firebase 模拟器 %{#Use-Firebase-emulators-with-Vue}%

使用一个演示项目在本地运行 Firestore 和 Realtime Database。本示例使用 Vue 3 和 Vite。对于 Nuxt，请参考[自动发现模拟器](/zh/nuxt/emulators.md)。

## 启动本地项目 %{#Start-a-local-project}%

安装 [Firebase CLI 以及模拟器的前置依赖](https://firebase.google.com/docs/emulator-suite/install_and_configure)。在一个测试目录中运行 `firebase init emulators`，并选择 Firestore、Realtime Database 和 Emulator UI。配置测试规则，让你的测试用户可以访问你要演练的路径。CLI 和 Vue 应用要使用同一个演示项目 ID。

```sh
firebase emulators:start --project demo-vuefire --only firestore,database
```

## 连接 SDK %{#Connect-the-SDK}%

用这个文件代替[快速开始](/zh/guide/getting-started.md#Setup)中的 `src/firebase.js`。它只会连接演示项目。请让端口与 CLI 输出的端口保持一致。在首次进行数据库操作之前，每个模拟器只连接一次。

```js
import { initializeApp } from 'firebase/app'
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore'
import { connectDatabaseEmulator, getDatabase } from 'firebase/database'

export const firebaseApp = initializeApp({
  projectId: 'demo-vuefire',
  databaseURL: 'https://demo-vuefire-default-rtdb.firebaseio.com',
})

connectFirestoreEmulator(getFirestore(firebaseApp), '127.0.0.1', 8080)
connectDatabaseEmulator(getDatabase(firebaseApp), '127.0.0.1', 9000)
```

将本示例集成到现有应用中时，请把模拟器连接代码放在仅用于开发环境的入口文件中。切勿将本地测试规则部署到你的生产项目中。

## 检查连接 %{#Check-the-connection}%

在第二个终端中使用 `npm run dev` 启动 Vue。在两个标签页中打开[写入示例](/zh/guide/writing-data.md)。在一个标签页中添加待办事项，观察它出现在另一个标签页中。在 Emulator UI 中确认该记录位于预期的数据库中。如果浏览器运行在另一台设备上，它的环回地址指向的是那台设备本身。
