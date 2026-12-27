class Bctx < Formula
  desc "Single-binary local codebase context engine for AI coding agents"
  homepage "https://github.com/saadel/bctx"
  version "__VERSION__"
  license "MIT"

  on_macos do
    on_arm do
      url "https://github.com/saadel/bctx/releases/download/v__VERSION__/bctx-__VERSION__-macos-arm64.tar.gz"
      sha256 "__SHA_MACOS_ARM64__"
    end
  end

  on_linux do
    on_intel do
      url "https://github.com/saadel/bctx/releases/download/v__VERSION__/bctx-__VERSION__-linux-x86_64.tar.gz"
      sha256 "__SHA_LINUX_X86_64__"
    end
    on_arm do
      url "https://github.com/saadel/bctx/releases/download/v__VERSION__/bctx-__VERSION__-linux-arm64.tar.gz"
      sha256 "__SHA_LINUX_ARM64__"
    end
  end

  def install
    bin.install "bctx"
  end

  test do
    assert_match "bctx", shell_output("#{bin}/bctx --help")
  end
end
