{ pkgs, ... }:

let
  # Pre-commit passes filenames as arguments through a shell word-split, so the
  # hooks below wrap node in a small script that quotes $PWD and "$@" safely.
  eslintHook = pkgs.writeShellScriptBin "baby-registry-eslint" ''
    exec "${pkgs.nodejs_22}/bin/node" "$PWD"/node_modules/eslint/bin/eslint.js --max-warnings 0 "$@"
  '';

  vitestHook = pkgs.writeShellScriptBin "baby-registry-vitest" ''
    exec "${pkgs.nodejs_22}/bin/node" "$PWD"/node_modules/vitest/vitest.mjs run
  '';
in
{
  # Git hooks are installed by https://github.com/cachix/git-hooks.nix when the
  # devenv shell is entered, and run by `devenv test` in CI. The generated
  # .pre-commit-config.yaml is not tracked (see .gitignore).
  git-hooks.hooks = {
    trim-trailing-whitespace.enable = true;
    end-of-file-fixer.enable = true;
    check-yaml.enable = true;
    check-json.enable = true;
    check-added-large-files.enable = true;
    check-case-conflicts.enable = true;
    check-merge-conflicts.enable = true;
    detect-private-keys.enable = true;

    actionlint.enable = true; # Validates every .github/workflows/*.yml

    # Secret scanning of staged changes. gitleaks reads what is about to be
    # committed, so a leaked secret is blocked before it lands on the remote.
    gitleaks.enable = true;

    eslint = {
      enable = true;
      name = "eslint";
      files = "(client|server)/src/.*\\.(js|mjs|jsx)$";
      entry = "${eslintHook}";
    };

    # The suite is tiny — re-running everything on any src change is cheaper
    # than reasoning about which tests a given file needs.
    vitest = {
      enable = true;
      name = "vitest";
      files = "(client|server)/src/.*\\.(js|mjs)";
      pass_filenames = false;
      entry = "${vitestHook}";
    };
  };

  packages = [ pkgs.pre-commit pkgs.nodejs_22 ];

  enterShell = ''
    echo "devenv shell ready — node $(${pkgs.nodejs_22}/bin/node --version)"
    echo "First time: npm ci && npm --prefix server ci && npm --prefix client ci"
    echo "Database:   docker compose up -d db"
    echo "Hooks:      pre-commit run --all-files (or 'devenv test')"
  '';

  enterTest = ''
    pre-commit run --all-files --show-diff-on-failure
  '';
}
