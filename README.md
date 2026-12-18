# DSH 系统监控 · dsh-win-sysmon

在 DeepSeek Harness 左侧栏底部查看 Windows 主机的 CPU、内存、系统盘剩余空间、网络收发速率和 GPU 活动。以 DSH `0.3.0-rc.4` 为兼容基准，声明的范围为 `^0.3.0-rc.4`。

## 安装和使用

在源码目录运行 `npm pack --ignore-scripts` 取得 `.tgz` 安装包，再通过 DSH 的插件管理器安装。若安装过本项目早期的 `dsh-sysmon` 本地测试版，先在插件管理器禁用旧版，避免出现两个图标；新版不会读取旧版的按钮与刷新设置。不要从 npm 安装 `dsh-sysmon`，那是另一个项目。

启用后，在左侧栏底部「设置」旁找到「系统监控」。点击图标可查看完整数据，按 Esc 或点击面板外关闭。

在面板底部的「按钮显示」选择 CPU（默认）、内存已用、系统盘剩余空间、网络 TX、网络 RX、显卡或仅图标。选择立即生效，在同一浏览器中再次打开相同的 DSH 地址时也会保留。展开侧栏时按钮上最多显示一项读数；折叠或空间不足时只显示图标。完整面板保留全部指标。

在同一面板的「刷新间隔」可选 **2.5 秒（默认）／5 秒／10 秒**。每轮采集结束后等待所选时长再发起下一轮，因此两次读数之间还会算上采集耗时。设置立即应用于后续请求，并保存在当前浏览器的同一 DSH 地址下。关闭监控面板后，侧栏按钮仍按所选间隔刷新；标签页不可见时暂停发起请求，回到页面时立即请求一次。临时读取失败时，重试间隔至少 5 秒。若同时打开多个标签页，主机合并并短暂缓存请求，但各可见页面各自安排刷新。

- **CPU**：所有逻辑处理器的平均非空闲时间比例。
- **内存**：已用／总物理内存。**系统盘**：Windows 系统盘可用空间，不是所有盘的合计，也不是磁盘活动率。容量用 Windows 常见的 1024 进制显示。
- **网络 TX / RX**：活动非回环接口的统计增量，包括活动的虚拟接口；经过虚拟接口和物理接口的流量可能被重复计入。速率用十进制字节／秒。
- **显卡**：Windows GPU Engine 计数器中最忙的单个引擎占用率；多显卡不会叠加成一个百分比。

首个 CPU、网络读数需要两个样本。驱动或系统计数器不可用时显示 `—`，不会显示为 0。采集不要求管理员权限；仅 DSH 主机所有者能访问指标，DSH 页面可见时才持续请求，多个请求共享采样结果。指标不保存、不上传到外部服务；禁用插件后停止采样。当前不支持 macOS 或 Linux；使用浏览器打开 DSH 时，需要支持 HTML Popover 的现代浏览器。

## 开发

在源码目录运行 `npm test`。在允许 Node 启动 Windows PowerShell 并使用子进程管道的 Windows 环境中，可运行 `npm run smoke:windows` 验证实际读数。插件没有第三方运行时依赖、构建步骤或安装脚本。

## English summary

A Windows host monitor for the bottom of the DeepSeek Harness sidebar. Install the `dsh-win-sysmon` bundle and select **System monitor** beside **Settings**. It shows CPU, physical memory, system-drive free space, network TX/RX, and the busiest GPU engine. You can choose the button readout and set the wait between samples to 2.5, 5, or 10 seconds. The browser remembers both settings and stops requesting readings when the tab is hidden. The authenticated monitor endpoint is owner-only; readings are not persisted or transmitted to external services. The plugin does not support macOS or Linux.

## 许可证 · License

[MIT](LICENSE) © 2026 MGHTprog.
