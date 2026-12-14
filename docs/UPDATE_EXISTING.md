# Update an existing BoardReady repository

This is a complete package. It is safe to merge files using unzip rather than replacing folders in Finder. Do not delete `.git` or create a new repository.

1. Export study progress in the running application. Close VS Code to avoid format-on-save while extracting. Open macOS Terminal and navigate to your existing project folder.
2. Back up your local project (including uncommitted changes) outside the repository:

```sh
backup="$HOME/Downloads/BoardReady-backup-$(date +%Y%m%d-%H%M%S)"
ditto "$PWD" "$backup"
```

3. Extract the complete package at the repository root:

```sh
unzip -o "$HOME/Downloads/BoardReady_V1.4.11_PWA.zip" -d .
```

4. Run `npm test`. The packaged files already have matching hashes. If a test fails, inspect the difference from the package before rebuilding. For intentional edits use `npm run release` after reviewing them.
5. Remove previously tracked Finder metadata (if present): `git rm --ignore-unmatch .DS_Store assets/.DS_Store`. Review `git status --short` and `git diff --stat`. Include the hidden `.nojekyll` file and all new test and audit files when staging the update.
6. Deploy at the same hosted address to retain access to saved progress. After deployment, finish or save any active exam and close all BoardReady windows. Reopen online and confirm V1.4.11 and **Ready for offline study** before testing in airplane mode.

Before sharing widely, verify the local hosted browser suite and physical-device checks described in QA_REPORT.md. If any browser test or device acceptance check fails, stop and inspect it before wider rollout.
