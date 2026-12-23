#!/bin/zsh
cd "$(dirname "$0")"
echo "正在启动 SUNSHINE CRM 7人协作测试环境 (http://127.0.0.1:5180)..."
open "http://127.0.0.1:5180"
npm run dev
