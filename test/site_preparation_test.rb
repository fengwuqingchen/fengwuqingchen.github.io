# frozen_string_literal: true
require "minitest/autorun"
require "tmpdir"
require_relative "../scripts/prepare-site"

class SitePreparationTest < Minitest::Test
  def test_real_history_including_rename_and_empty_untracked_files
    Dir.mktmpdir("blog-history-") do |repo|
      FileUtils.mkdir_p(File.join(repo, "_posts"))
      system("git", "-C", repo, "init", "-q") or raise "git init"
      path = File.join(repo, "_posts", "old.md")
      File.write(path, "content\n")
      system("git", "-C", repo, "add", ".") or raise "git add"
      system("git", "-C", repo, "-c", "user.name=Test", "-c", "user.email=test@example.invalid", "commit", "-qm", "initial <example>") or raise "git commit"
      system("git", "-C", repo, "mv", "_posts/old.md", "_posts/new.md") or raise "git mv"
      system("git", "-C", repo, "-c", "user.name=Test", "-c", "user.email=test@example.invalid", "commit", "-qm", "rename") or raise "git commit"
      File.write(File.join(repo, "_posts", "untracked.md"), "not committed")
      records = SitePreparation.history(repo, repo)
      assert_equal ["rename", "initial <example>"], records.fetch("_posts/new.md").fetch("commits").map { |item| item.fetch("subject") }
      refute records.key?("_posts/untracked.md")
      assert_match(/\A\d{4}-\d{2}-\d{2}\z/, records.fetch("_posts/new.md").fetch("updated"))
    end
  end

  def test_prepare_rejects_overwriting_existing_destination
    Dir.mktmpdir("blog-prepare-") do |repo|
      error = assert_raises(RuntimeError) { SitePreparation.prepare(repo, repo) }
      assert_includes error.message, "拒绝覆盖"
    end
  end
end
