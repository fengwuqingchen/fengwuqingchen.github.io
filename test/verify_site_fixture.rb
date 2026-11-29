# frozen_string_literal: true

require "json"
require "nokogiri"

root = File.expand_path(ARGV.fetch(0))
manifest = JSON.parse(File.read(File.join(root, "manifest.json")))
site = File.join(root, "site")
read_page = ->(url) { File.read(File.join(site, url.delete_prefix("/"), "index.html")) }
ordinary = manifest.fetch("ordinary_url")
reference = manifest.fetch("reference_url")
former_ai = manifest.fetch("former_ai_url")
html = manifest.fetch("html_url")
home = read_page.call("/")
category = read_page.call("/categories/tech/")
overview = Nokogiri::HTML(read_page.call("/categories/"))
overview.css('.category-group').each do |group|
  count = group.at_css('.category-group-header > span').text.to_i
  expected_preview = [count, 3].min
  raise "分类预览数量错误" unless group.css('.category-posts li').size == expected_preview
  link = group.at_css('.category-title-link')['href']
  raise "分类链接错误" unless link.match?(%r{\A/categories/[a-z0-9-]+/\z})
  more = group.at_css('.category-more')
  raise "分类省略入口错误" unless (count > 3 ? more && more['href'] == link && more.text == '...' : more.nil?)
end
home_document = Nokogiri::HTML(home)
raise "装饰命令仍留在首页" unless home_document.css('.terminal-line').empty?
raise "首页缺少背景插画" unless home_document.at_css('.site-atmosphere')
raise "分类页不应渲染背景插画" if Nokogiri::HTML(category).at_css('.site-atmosphere')
feed = File.read(File.join(site, "feed.xml"))
raise "普通文章未出现在首页／分类" unless home.include?(ordinary) && category.include?(ordinary)
[home, category].each do |content|
  raise "引用资料或 HTML 泄漏到普通入口" if content.include?(reference) || content.include?(html)
  raise "旧 AI 标记文章未按普通文章展示" unless content.include?(former_ai)
end
# Ordinary feed entries can link to auxiliary notes/HTML. Those references
# must not become independent feed entries.
feed_document = Nokogiri::XML(feed) { |config| config.nonet }
entry_urls = feed_document.xpath('//atom:entry/atom:id | //atom:entry/atom:link/@href', 'atom' => 'http://www.w3.org/2005/Atom').map(&:text)
# Feed plugins may cap recent entries; the intentionally old fixture can fall
# outside that cap as real posts accumulate. Require ordinary entries, not the
# presence of this particular 2000-dated fixture.
raise "普通文章未出现在订阅条目" unless entry_urls.any? { |url| url.match?(%r{\Ahttps?://[^/]+/posts/}) }
raise "引用资料或 HTML 被列为独立订阅条目" if entry_urls.any? { |url| url.end_with?(reference) || url.end_with?(html) }
raise "旧 AI 标记文章未加入 RSS" unless entry_urls.any? { |url| url.end_with?(former_ai) }
former_page = read_page.call(former_ai)
raise "普通文章被排除搜索" if former_page.match?(/<main[^>]+data-pagefind-ignore="all"/)
raise "普通文章被标记为 noindex" if former_page.include?('content="noindex, nofollow"')
raise "普通文章仍显示 AI 提示" if former_page.include?('AI 生成的引用资料')
raise "普通文章分类错误" unless former_page.include?('/categories/tech/')
reference_page = read_page.call(reference)
raise "引用资料被加入全文搜索" unless reference_page.match?(/<main[^>]+data-pagefind-ignore="all"/)
raise "引用资料正文缺失" unless reference_page.include?("Reference fixture content")
raise "导航仍有 AI 专区" if home_document.css('.site-nav a').any? { |node| node['href'] == '/ai/' }
raise "仍生成 AI 主题列表" if File.exist?(File.join(site,'ai','categories','tech','index.html'))
html_page = read_page.call(html)
raise "HTML 查看页缺少加载按钮" unless html_page.include?("data-html-load")
raise "HTML 附件已直接执行" if html_page.include?('id="counter"')
raise "HTML 被加入全文搜索" unless html_page.match?(/<main[^>]+data-pagefind-ignore="all"/)
payload = JSON.parse(File.read(File.join(site, manifest.fetch("payload"))))
raise "HTML 数据包损坏" unless payload["html"].include?('id="counter"') && payload["version"] == 1
raise "旧文章数量异常" unless manifest.fetch("existing_posts").size >= 5
puts "PASS: unified articles/category/feed/search, unlisted references and isolated HTML data payload."
