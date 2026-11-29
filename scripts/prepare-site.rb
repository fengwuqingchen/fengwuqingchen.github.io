#!/usr/bin/env ruby
# frozen_string_literal: true

require "fileutils"
require "open3"
require "yaml"
require_relative "generate-category-pages"

# Work on a disposable copy. Never rewrite the author's tracked Markdown.
module SitePreparation
  OMIT = %w[.git .github .agents .claude node_modules _site _site-fixture _prepared generated-categories .jekyll-cache scripts test docs skills].freeze
  def self.history(repo, source)
    entries = {}
    %w[_posts _references].each do |collection|
      Dir[File.join(source, collection, "**", "*.{md,markdown}")].sort.each do |file|
        relative = file.delete_prefix("#{source}/")
        output, status = Open3.capture2("git", "-C", repo, "log", "--follow", "--format=%H%x1f%cs%x1f%s", "--", relative)
        next unless status.success?
        commits = output.lines.each_with_object([]) do |line, result|
          hash, date, subject = line.chomp.split("\x1f", 3)
          next unless hash&.match?(/\A[a-f0-9]{40,64}\z/) && date && subject
          result << { "hash" => hash, "short" => hash[0, 7], "date" => date, "subject" => subject }
        end
        entries[relative] = { "commits" => commits, "updated" => commits.first && commits.first["date"] } unless commits.empty?
      end
    end
    entries
  end

  def self.prepare(repo, destination, source: repo)
    repo, destination, source = [repo, destination, source].map { |path| File.expand_path(path) }
    raise "构建目标必须不存在，拒绝覆盖：#{destination}" if File.exist?(destination)
    raise "构建目标不能包含源码目录" if source == destination || source.start_with?(destination + "/")
    entries = Dir.children(source).reject { |entry| OMIT.include?(entry) || entry.start_with?(".git") }
    FileUtils.mkdir_p(destination)
    entries.each { |entry| FileUtils.cp_r(File.join(source, entry), File.join(destination, entry)) }
    FileUtils.mkdir_p(File.join(destination, "_data"))
    File.write(File.join(destination, "_data", "article_history.yml"), YAML.dump(history(repo, source)))
    generate_category_pages(destination)
    raise "文章组件构建失败；原始文章未修改" unless system("node", File.join(repo, "scripts/article-components.mjs"), destination, chdir: repo)
    destination
  end
end

if $PROGRAM_NAME == __FILE__
  repo = File.expand_path("..", __dir__)
  puts SitePreparation.prepare(repo, ARGV.fetch(0, File.join(repo, "_prepared")), source: ARGV.fetch(1, repo))
end
