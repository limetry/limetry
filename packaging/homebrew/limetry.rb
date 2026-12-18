class Limetry < Formula
  desc "CLI for Limetry agent action governance — setup, policy, eval, and audit"
  homepage "https://limetry.org"
  url "https://registry.npmjs.org/@limetry/cli/-/cli-1.2.133.tgz"
  sha256 "a53fd7d732ca9e43321e14a0ce7f3147b2dca81051ea3abfbd29e4dbc12836f7"
  license "MIT"
  head "https://github.com/limetry/limetry.git", branch: "main"

  livecheck do
    url "https://registry.npmjs.org/@limetry/cli/latest"
    regex(/["']version["']:\s*["']([^"']+)["']/i)
  end

  depends_on "node"

  allow_network_access! :build

  def install
    # Same shape as Language::Node.std_npm_args, but without --min-release-age.
    # Limetry stamps @limetry/cli and @limetry/sdk together, so caret deps resolve
    # to same-day publishes and fail Homebrew's 1-day npm cooldown.
    Language::Node.setup_npm_environment
    pack = Language::Node.pack_for_installation
    (libexec/"lib").mkpath
    system "npm", "install", "--global", "--build-from-source", "--ignore-scripts",
           "--prefix=#{libexec}",
           "--#{Language::Node.npm_cache_config}",
           "#{Dir.pwd}/#{pack}"
    bin.install_symlink libexec.glob("bin/*")
  end

  test do
    assert_match(/v?#{Regexp.escape(version)}/, shell_output("#{bin}/limetry --version"))
    assert_match "Limetry CLI", shell_output("#{bin}/limetry --help")
  end
end
