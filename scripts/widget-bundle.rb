# frozen_string_literal: true

require "open3"
require_relative "html-bundle"

# The module entry's directory is the dependency boundary. Everything becomes
# inert JSON data and is executed only after a reader opts into an opaque iframe.
class WidgetBundle < HtmlBundle
  def compile(path)
    raise "widget 不允许符号链接" if File.symlink?(path) || File.symlink?(File.dirname(path))
    @root = File.realpath(File.dirname(path))
    path = @entry = File.join(@root, File.basename(path))
    check_path(@entry)
    @overrides = {}
    if %w[.js .mjs].include?(File.extname(path).downcase)
      bundle = bundle_module(path, "widget")
      @overrides[@entry] = "<!doctype html><html><head><style>#{bundle.fetch('css')}</style></head><body><div id=\"widget-root\"></div><script>#{bundle.fetch('js')}</script></body></html>"
    else
      raw = read(path).force_encoding("UTF-8")
      doc = Nokogiri::HTML(raw, nil, "UTF-8") { |config| config.nonet }
      doc.css('script[type="module"]').each do |node|
        raise "widget HTML module 必须通过 src 引用本地 .js/.mjs 文件" unless node["src"]
        target = local_path(node["src"], path)
        bundle = bundle_module(target, "script")
        node.remove_attribute("src")
        node.remove_attribute("type")
        node.content = bundle.fetch("js")
        style = Nokogiri::XML::Node.new("style", doc)
        style.content = bundle.fetch("css")
        doc.at_css("head").add_child(style) if doc.at_css("head")
        # Native modules run after parsing but before DOMContentLoaded. Put the
        # self-contained classic bundles after all body markup, in source order:
        # direct DOM access works and their own DOMContentLoaded handlers still
        # register in time. Wrapping execution in that event would be too late.
        node.unlink
        doc.at_css("body").add_child(node)
      end
      @overrides[@entry] = doc.to_html
    end
    super(path)
  end

  def read(path)
    check_path(path) if @root
    bytes = super
    (@overrides&.fetch(File.realpath(path), bytes) || bytes).dup
  end

  def local_path(target, base)
    decoded = CGI.unescapeHTML(target.to_s.strip)
    raw = URI::DEFAULT_PARSER.unescape(decoded.split(/[?#]/, 2).first.to_s)
    check_path(File.expand_path(raw, File.dirname(base))) unless raw.empty? || decoded.match?(%r{\A(?:[a-z][\w+.-]*:|//)}i)
    path = super
    check_path(path)
    path
  end

  private

  def check_path(path)
    expanded = File.expand_path(path)
    raise "widget 依赖不能越过入口所在文件夹" unless expanded == @root || expanded.start_with?(@root + File::SEPARATOR)
    relative = expanded.delete_prefix(@root + File::SEPARATOR)
    current = @root
    relative.split(File::SEPARATOR).each do |part|
      current = File.join(current, part)
      raise "widget 不允许符号链接：#{current}" if File.symlink?(current)
    end
  end

  def bundle_module(path, mode)
    # JS entry symlinks and each esbuild dependency are checked independently.
    check_path(path)
    output, error, status = Open3.capture3("node", File.join(__dir__, "widget-bundle.mjs"), path, mode)
    raise "widget 模块打包失败（请先 npm ci）：#{error.strip}" unless status.success?
    result = JSON.parse(output)
    result.fetch("inputs").each { |input| read(input) }
    raise "widget 脚本包含 HTML 结束标签" if result.fetch("js").match?(%r{</script}i)
    raise "widget 样式包含 HTML 结束标签" if result.fetch("css").match?(%r{</style}i)
    result
  rescue Errno::ENOENT
    raise "widget 模块打包需要 Node.js，请先安装 Node.js 并 npm ci"
  end
end
