# DSH 系统监控 · dsh-win-sysmon

在 DeepSeek Harness 中常驻显示自选的 Windows 主机指标，点击查看可独立定制的详情。以 DSH `0.3.0-rc.4` 为兼容基准，声明的范围为 `^0.3.0-rc.4`。

## 安装和使用

在源码目录运行 `npm pack --ignore-scripts` 取得 `.tgz` 安装包，再通过 DSH 的插件管理器安装。若安装过本项目早期的 `dsh-sysmon` 本地测试版，先在插件管理器禁用旧版，避免出现两个图标；新版不会读取旧版的按钮与刷新设置。不要从 npm 安装 `dsh-sysmon`，那是另一个项目。

启用后，在左侧栏底部「设置」旁打开「系统监控」→「自定义布局」。

- **常驻显示**：勾选多项，拖动箭头或用「上移/下移」排序；各项可选数字、进度条或趋势（运行时长只显示数字）。默认 CPU、内存和下载速率；全部取消即仅图标。侧栏折叠时显示图标，空间不足时优先保留排在前面的完整读数。
- **详情面板**：CPU、内存、磁盘、网络、GPU、电源和进程排行可独立隐藏、排序，点模块标题展开。网卡筛选只影响汇总，不影响逐网卡详情。
- **显示位置**：可放在原来的左侧栏底部，也可放在会话右上角。选择位置后点「完成」，无会话右上角时自动回到左侧栏。按 Esc 或点击面板外关闭。
- **保存**：布局保存在当前浏览器、当前 DSH 地址，不写入主机配置；旧版的单项选择、仅图标和刷新间隔会沿用。支持恢复默认。

**刷新间隔**是每轮读取完成后等待 **2.5 秒（默认）／5 秒／10 秒**，不是固定采样周期。同页两个位置共用一个刷新循环；标签页不可见时暂停请求，回到页面时恢复。主机会合并多个标签页的并发请求并短暂缓存结果。进程、磁盘活动等数据独立低频采样，不阻塞快指标。趋势仅在页面内存中保留最多 120 个、最近 10 分钟以内的采样；更改网卡筛选会清空旧汇总曲线。

- **CPU／内存**：总占用、逻辑处理器占用和基于 Windows 性能计数器的整机频率估算（并非逐核实时频率）、运行时长；物理内存已用／总量及可用量、内存已提交／提交上限、Windows 报告的虚拟内存已用／总量及可用量、缓存和分页速率。页面文件按路径列出当前已用／已分配与峰值占用；提交量、虚拟内存用量都不等于页面文件用量。相应占用率达到 90% 时读数标红，低于 90% 或读数不可用时不标红。CPU 进程排行按整机算力归一，内存排行按工作集。
- **磁盘**：系统盘剩余/总容量、可读的本地卷，以及物理盘独立的吞吐、IOPS、活动率。容量以 1024 进制显示。
- **网络**：活动非回环接口的收发速率（十进制字节／秒）。默认包含虚拟接口，物理及虚拟网卡可能重复计入同一流量；可在布局中明确选择纳入汇总的网卡。
- **GPU／电源**：按适配器和引擎列出利用率、独立/共享显存已用量；设备名称不可用时用计数器标识。总 GPU 百分比是最忙的引擎，并非对显卡或引擎求和。支持读取时显示电量、充电和插电状态及预计续航。

首个 CPU、网络读数需要两个样本。某些数据取决于 Windows 计数器、硬件和权限，读不到时显示 `—` 或不列出设备，不用 0 填补。默认不要求管理员权限；仅 DSH 主机所有者能访问监控（包括进程名称），不把指标写入磁盘或上传到外部服务。关闭插件会停止采集。当前没有 Windows 系统托盘，不支持 macOS 或 Linux 主机；浏览器需支持 HTML Popover。

## 开发

在源码目录运行 `npm test`。在允许 Node 启动 Windows PowerShell 并使用子进程管道的 Windows 环境中，可运行 `npm run smoke:windows` 验证实际读数。插件没有第三方运行时依赖、构建步骤或安装脚本。

## English summary

A Windows host monitor inside DeepSeek Harness. Choose and reorder always-visible metrics and detail sections independently, then place the strip in the sidebar footer or the conversation header. It includes CPU cores, memory, disk activity, per-adapter networking and GPU readings, battery status and top processes where available. Layout settings stay in the browser; history is held only in memory. The endpoint is owner-only and readings are not sent to external services.

## 许可证 · License

[MIT + NO CLAUDE（MITNC-1.0）](LICENSE) © 2026 MGHTprog。仅适用于本版本的原创内容，不影响历史版本的既有授权或第三方软件的许可。
