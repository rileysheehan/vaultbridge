class Vaultbridge < Formula
  desc "Obsidian vault settings migration tool"
  homepage "https://github.com/rileysheehan/vaultbridge"
  url "https://registry.npmjs.org/vaultbridge/-/vaultbridge-VERSION.tgz"
  # sha256 — update this after each release: `curl -s <url> | shasum -a 256`
  license "ISC"

  depends_on "node"

  def install
    system "npm", "install", *std_npm_args
    bin.install_symlink Dir["#{libexec}/bin/*"]
  end

  test do
    assert_match "VaultBridge", shell_output("#{bin}/vaultbridge --help")
  end
end
