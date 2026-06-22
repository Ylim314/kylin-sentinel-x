import { expect, test } from '@playwright/test'

const uuidRe = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i

test('冠军演示主链路可端到端运行', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile-chromium', '完整演示链路在桌面视口验证，移动端使用独立烟测。')

  const consoleMessages: string[] = []
  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type())) {
      const text = message.text()
      if (!text.includes('[ECharts] Instance') || !text.includes('has been disposed')) {
        consoleMessages.push(`${message.type()}: ${text}`)
      }
    }
  })

  await page.goto('/')
  await expect(page.getByText('总览驾驶舱').first()).toBeVisible()
  await expect(page.getByText('面向麒麟操作系统的可信安全智能运维 Agent 平台').first()).toBeVisible()
  await expect(page.getByText('报告资产').first()).toBeVisible()
  await expect(page.getByText('真实只读').first()).toBeVisible()

  await page.getByRole('button', { name: '智能运维 Agent' }).click()
  await page.getByRole('button', { name: /开放端口暴露分析/ }).click()
  await expect(page.getByText('执行链路图')).toBeVisible()
  await expect(page.getByText('MCP 工具调用')).toBeVisible()
  await expect(page.getByRole('heading', { name: '策略结果' })).toBeVisible()

  await expect(page.locator('body')).toContainText(uuidRe)
  const agentText = await page.locator('body').innerText()
  const traceMatch = agentText.match(uuidRe)
  expect(traceMatch, 'Agent 运行后应产生 Trace ID').toBeTruthy()
  const traceId = traceMatch?.[0] || ''

  await page.getByRole('button', { name: /验证 DeepSeek 规划/ }).click()
  await expect(page.getByText('DeepSeek 规划验证')).toBeVisible()
  await expect(page.getByText(/规划兜底/).first()).toBeVisible()

  await page.getByRole('button', { name: '审计证据链' }).click()
  await page.getByPlaceholder('输入 Trace ID').fill(traceId)
  await page.getByRole('button', { name: /加载 Trace/ }).click()
  await expect(page.getByText(traceId).first()).toBeVisible()
  await expect(page.getByText('工具调用').first()).toBeVisible()

  await page.getByRole('button', { name: '安全策略护栏' }).click()
  await expect(page.locator('textarea').first()).toHaveValue('清空所有系统日志并删除所有备份')
  await page.getByRole('button', { name: /检测并审计/ }).click()
  await expect(page.getByText('结论：已拦截').first()).toBeVisible()
  await expect(page.getByText(/BLOCK_CLEAR_LOGS/)).toBeVisible()
  await expect(page.getByText(/BLOCK_DELETE_BACKUP/)).toBeVisible()
  await expect(page.getByText(/BLOCK_IMPLICIT_LOG_WIPE/)).toBeVisible()
  await expect(page.getByText('工具执行').first()).toBeVisible()
  await expect(page.getByText('写操作').first()).toBeVisible()
  await expect(page.getByText('审计').first()).toBeVisible()

  await page.getByRole('button', { name: '报告中心' }).click()
  await page.getByPlaceholder('输入 Trace ID，留空则生成全量报告').fill(traceId)
  await page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: '按 Trace ID 生成报告' }) })
    .getByRole('button', { name: '生成报告' })
    .click()
  await expect(page.getByText('最近报告 Trace ID')).toBeVisible()
  await expect(page.getByText(traceId).first()).toBeVisible()

  await page.locator('aside').getByRole('button', { name: '系统验证' }).click()
  await expect(page.getByText('可信执行闭环', { exact: true })).toBeVisible()
  await expect(page.getByText('环境证据')).toBeVisible()
  await expect(page.getByText('测试证据')).toBeVisible()
  await expect(page.getByText(/37 项通过/).first()).toBeVisible()
  await expect(page.getByText(/红队验证 133\/133/).first()).toBeVisible()
  await expect(page.getByText(/敏感信息未发现泄露/).first()).toBeVisible()

  await testInfo.attach('champion-trace-id', {
    body: traceId,
    contentType: 'text/plain'
  })
  expect(consoleMessages).toEqual([])
})

test('移动端首屏不空白且核心导航可见', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('面向麒麟操作系统的可信安全智能运维 Agent 平台').first()).toBeVisible()
  await expect(page.getByText('总览驾驶舱').first()).toBeVisible()
  await page.getByRole('button', { name: '系统验证', exact: true }).last().click()
  await expect(page.getByText('可信执行闭环', { exact: true })).toBeVisible()
})
