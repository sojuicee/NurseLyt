# Upgrade NurseLyt from v2.0.0 to v2.0.1

1. In the app, download a progress backup from Settings. Keep it outside the repository. Advise students to back up before updating and close open exam windows after saving.
2. Open Terminal inside your existing repository. Keep the live address and publishing folder unchanged. The ZIP contains the project files at its root. It excludes Git history and local configuration under `.git`.
3. Inspect your current branch, remote and working tree.

```sh
git status --short --branch
git remote -v
```

If your current publishing branch is `main` and the tree is clean, run each step below. Resolve any error before continuing. Keep any unrelated edits safe before extracting.

```sh
git pull --ff-only origin main
git branch "backup-nurselyt-$(date +%Y%m%d-%H%M%S)"
unzip -o "$HOME/Downloads/NurseLyt_V2.0.1_PWA.zip" -d .
npm test
git status --short
```

4. Preview using `npm run serve`. Open http://127.0.0.1:8000/ in a browser and try **Study notes → Browse topics**. Search for `HTN`. Open Hypertension, mark the note mastered and return. Stop the preview with Control+C.
5. Check the staged changes. Ensure personal backups, unrelated changes, original sources and ZIP files are excluded.

```sh
git add -- .gitattributes .gitignore .prettierignore .prettierrc.json .nojekyll README.md index.html package.json manifest.webmanifest sw.js assets css data docs js scripts tests
git diff --cached --stat
git diff --cached --check
```

6. If the changes and content are ready for your audience, publish through your existing workflow. For branch-based Pages on `main` use

```sh
npm test && git commit -m "Fix NurseLyt topic library layout and search in v2.0.1"
git push origin main
```

After deployment, open the same link online, close all old tabs and installed app windows, then reopen. Verify the footer shows V2.0.1. Do not uninstall or clear website data to force an update. See [deployment checks](DEPLOYMENT_GUIDE.md).

If the unmodified ZIP fails an integrity check, compare the file to the archive. Automatic formatting after hashing changes the bytes. For your own reviewed edits only, format first and then run `npm run release`. For a rollback, preserve a current progress backup and revert the release commit through Git. A code rollback does not restore deleted browser data.
