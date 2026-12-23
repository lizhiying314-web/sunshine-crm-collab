import { execSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const mode = process.argv[2] || 'pull'

function run(cmd, cwd = process.cwd()) {
  execSync(cmd, { stdio: 'inherit', cwd })
}

function getOutput(cmd, cwd = process.cwd()) {
  try {
    return execSync(cmd, { encoding: 'utf8', cwd }).trim()
  } catch {
    return ''
  }
}

const remoteUrl = getOutput('git remote get-url origin')
if (!remoteUrl) {
  console.log('\n⚠️  尚未绑定 GitHub 远程仓库 (origin)。\n')
  process.exit(1)
}

function deployDistToGhPages() {
  const distDir = path.resolve(process.cwd(), 'dist')
  if (!fs.existsSync(distDir)) {
    run('npm run build')
  }
  fs.writeFileSync(path.join(distDir, '.nojekyll'), '')

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sunshine-crm-pages-'))
  try {
    fs.cpSync(distDir, tmpDir, { recursive: true })
    run('git init', tmpDir)
    run('git checkout -b gh-pages', tmpDir)
    run('git add -A', tmpDir)
    const now = new Date().toISOString().slice(0, 16).replace('T', ' ')
    run(`git commit -m "deploy: 在线测试环境同步 (${now})"`, tmpDir)
    run(`git push -f "${remoteUrl}" gh-pages:gh-pages`, tmpDir)
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
}

if (mode === 'pull') {
  console.log('🔄 正在从 GitHub 拉取 7 人团队最新框架与模块进度...')
  run('git pull --rebase origin main')
  console.log('✅ 已同步至最新版本！')
} else if (mode === 'deploy') {
  console.log('🌐 正在打包并更新线上测试环境网站 (gh-pages)...')
  run('npm run build')
  deployDistToGhPages()
  console.log('✅ 线上测试网站已发布更新！')
} else if (mode === 'push') {
  console.log('🔍 第 1/5 步：执行构建自检 (npm run build)，确保代码零报错...')
  run('npm run build')

  const status = getOutput('git status --porcelain')
  if (status) {
    console.log('📦 第 2/5 步：保存本地修改记录...')
    run('git add .')
    const now = new Date().toISOString().slice(0, 16).replace('T', ' ')
    run(`git commit -m "feat: 团队模块进度同步 (${now})"`)
  } else {
    console.log('ℹ️  本地无新增未提交文件，继续同步远端...')
  }

  console.log('🔄 第 3/5 步：拉取并合并团队其他人最新提交 (git pull --rebase)...')
  run('git pull --rebase origin main')

  console.log('🚀 第 4/5 步：推送源码到 GitHub 主分支 (main)...')
  run('git push origin main')

  console.log('🌐 第 5/5 步：重新构建合并后的完整平台并同步至线上测试环境网站...')
  run('npm run build')
  deployDistToGhPages()

  console.log('\n🎉 全部同步成功！约 10~20 秒后刷新测试网址即可看到最新进展：')
  console.log('👉 https://lizhiying314-web.github.io/sunshine-crm-collab/\n')
}
