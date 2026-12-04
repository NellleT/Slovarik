cask "slovarik" do
  version "0.5.0"
  sha256 "82642f3e9ad78c1b791346571f6fcbbf61d68f8aded44f1c7f1a7e418d86672a"

  url "https://github.com/NellleT/Slovarik/releases/download/v#{version}/Slovarik_#{version}_universal.dmg"
  name "Slovarik"
  desc "Flashcards for German vocabulary with automatic explanations and translations"
  homepage "https://github.com/NellleT/Slovarik"

  livecheck do
    url :url
    strategy :github_latest
  end

  depends_on macos: ">= :monterey"

  app "Slovarik.app"

  # Builds are not notarized by Apple, so Gatekeeper would refuse to open them.
  # Removing the quarantine flag is what "Open Anyway" in System Settings does.
  postflight do
    system_command "/usr/bin/xattr",
                   args: ["-dr", "com.apple.quarantine", "#{appdir}/Slovarik.app"]
  end

  zap trash: [
    "~/Library/Application Support/io.slovarik.desktop",
    "~/Library/Caches/io.slovarik.desktop",
    "~/Library/WebKit/io.slovarik.desktop",
  ]
end
