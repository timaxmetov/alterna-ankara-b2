#!/usr/bin/env bash
# ship.sh d.b2.NN "описание" — собрать день, выгрузить в свою папку, задеплоить,
# переэкспортировать предыдущий день (ссылка «День N →») и запушить его и хаб.
set -euo pipefail
ID="$1"; DESC="$2"
HUB="/c/Users/Hp/claudee/alterna-ankara-b2"
cd "$HUB"
NN="${ID##*.}"; PREV=$(printf "d.b2.%02d" $((10#$NN - 1)))
node tools/build.mjs "$ID" "$PREV" | tail -1
node tools/export.mjs "$ID" "$PREV" | grep "→"
MSG="День $((10#$NN)): ${DESC}

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
DIR=$(ls -d /c/Users/Hp/claudee/alterna-b2-"$NN"-* | head -1)
[ -n "${SKIP_DEPLOY:-}" ] && echo "deploy skipped: $(basename "$DIR")" || ( cd "$DIR" && bash ~/.claude/skills/deploy-site/deploy.sh "$(basename "$DIR")" "Alterna B2 · день $((10#$NN)): ${DESC} (Анкара)" 2>&1 | grep -E "LIVE|ERROR|too many|rror" || echo "DEPLOY FAILED: $(basename "$DIR")" )
PDIR=$(ls -d /c/Users/Hp/claudee/alterna-b2-$(printf "%02d" $((10#$NN - 1)))-* | head -1)
for d in "$PDIR" "$HUB"; do
  ( cd "$d" && git add -A && { git diff --cached --quiet || git commit -qm "$MSG"; } && git push -q 2>&1 | grep -v "LF will" || true; echo "pushed $(basename "$d") $(git log -1 --format=%h)" )
done
