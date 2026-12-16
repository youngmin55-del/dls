# encoding: utf-8
# 디엘에스 기획설계 — 스케치업 자동 변환 (SketchUp 2018 이상)
# 앱에서 스케치업 버튼을 누르면 '다운로드' 폴더에 스크립트가 받아지고,
# 스케치업이 켜져 있으면 몇 초 안에 그 모델을 .skp 파일로 저장합니다.
#  - 지금 열려 있는 모델은 건드리지 않습니다 (모델을 만들어 .skp 로 저장한 뒤 되돌림)
#  - 저장 위치: 앱이 알려준 프로젝트 검토 폴더, 없으면 다운로드 폴더
#  - 열려 있는 모델이 비어 있으면 저장한 .skp 를 바로 엽니다
# 수동: 확장 프로그램 > DLS 기획설계 > 스크립트 불러오기
require 'sketchup.rb'
require 'digest/md5'

module DLS
  module Skp
    MARK = '디엘에스 기획설계'
    @busy = false
    @started = Time.now

    def self.downloads
      h = (ENV['USERPROFILE'] || Dir.home).dup
      h = h.valid_encoding? ? h.encode('UTF-8') : h.force_encoding('UTF-8')
      File.join(h, 'Downloads')
    rescue
      File.join(Dir.home, 'Downloads')
    end

    def self.read_utf8(path)
      s = File.open(path, 'rb') { |f| f.read }.force_encoding('UTF-8')
      s.sub(/\A\uFEFF/, '')
    end

    def self.done?(path)
      Sketchup.read_default('DLS_done', Digest::MD5.hexdigest(path), false)
    end

    def self.mark_done(path)
      Sketchup.write_default('DLS_done', Digest::MD5.hexdigest(path), true)
    end

    # 스크립트를 실행해 생긴 것을 .skp 로 저장하고, 지금 모델은 원래대로 되돌린다
    def self.convert(path)
      code = read_utf8(path)
      return nil unless code[0, 400].include?(MARK)
      dest = (code[/^# DLS-SAVE: (.+)$/, 1] || '').strip
      dest = path.sub(/\.rb\z/i, '.skp') if dest.empty?
      model = Sketchup.active_model
      blank = model.path.to_s.empty? && model.entities.length == 0 && !model.modified?
      before = model.active_entities.to_a
      model.start_operation('DLS 변환', true)
      # 스크립트 안의 작업 단위는 이 변환 안에 묶는다
      orig_start = Sketchup::Model.instance_method(:start_operation)
      orig_commit = Sketchup::Model.instance_method(:commit_operation)
      model.define_singleton_method(:start_operation) { |*a| true }
      model.define_singleton_method(:commit_operation) { |*a| true }
      ENV['DLS_JOB'] = '1'
      ok = false
      begin
        Module.new.module_eval(code, path)   # 변수·상수가 다른 확장과 섞이지 않게
        made = model.active_entities.to_a - before
        unless made.empty?
          grp = model.active_entities.add_group(made)
          ok = grp.to_component.definition.save_as(dest)
          grp.erase! if grp.valid?            # 현재 모델에서 지움 (되돌리기와 이중 안전장치)
        end
      ensure
        ENV.delete('DLS_JOB')
        class << model; remove_method :start_operation rescue nil; remove_method :commit_operation rescue nil; end
        model.abort_operation
      end
      raise '저장하지 못했습니다' unless ok
      Sketchup.open_file(dest) if blank
      dest
    end

    def self.scan
      return if @busy
      @busy = true
      begin
        dir = downloads
        Dir.glob(File.join(dir, '*.rb')).each do |f|
          f = f.dup.force_encoding('UTF-8')
          next if done?(f)
          mt = File.mtime(f) rescue next
          next if mt < @started - 3600       # 스케치업이 꺼져 있던 1시간 안의 것까지만
          next if Time.now - mt < 1.5          # 받는 중
          mark_done(f)
          begin
            out = convert(f)
            if out
              File.delete(f) rescue nil
              Sketchup.status_text = "DLS: 저장 완료 — #{out}"
              UI.messagebox("DLS 스케치업 파일을 저장했습니다.\n#{out}") unless Sketchup.active_model.path.to_s == out
            end
          rescue Exception => e
            UI.messagebox("DLS: 변환 중 오류\n#{File.basename(f)}\n#{e.message}")
          end
        end
      ensure
        @busy = false
      end
    end

    def self.manual
      path = UI.openpanel('DLS 스크립트(.rb) 선택', downloads, 'DLS 스크립트 (*.rb)|*.rb||')
      return unless path
      path = path.dup.force_encoding('UTF-8')
      begin
        out = convert(path)
        UI.messagebox(out ? "저장했습니다.\n#{out}" : 'DLS 기획설계 스크립트가 아닙니다.')
      rescue Exception => e
        UI.messagebox("DLS: 변환 중 오류\n#{e.message}")
      end
    end

    unless file_loaded?(__FILE__)
      m = UI.menu('Plugins').add_submenu('DLS 기획설계')
      m.add_item('스크립트 불러오기 (.rb → .skp)') { manual }
      m.add_item('다운로드 폴더 지금 확인') { scan }
      UI.start_timer(3, true) { scan }
      file_loaded(__FILE__)
    end
  end
end
