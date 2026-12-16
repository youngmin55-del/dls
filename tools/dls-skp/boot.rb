# encoding: utf-8
# DLS 기획설계 — 스케치업 시작 때 작업 스크립트를 실행하고 .skp 로 저장
UI.start_timer(2.0, false) do
  dir = ENV['DLS_JOB'].to_s
  begin
    load File.join(dir, 'job.rb')
    dest = File.read(File.join(dir, 'dest.txt'), :encoding => 'bom|utf-8').strip
    model = Sketchup.active_model
    ok = begin; model.save(dest); rescue; false; end
    unless ok
      model.save(File.join(dir, 'job.skp'))
    end
    File.write(File.join(dir, ok ? 'done' : 'fallback'), 'ok')
  rescue Exception => e
    begin; File.write(File.join(dir, 'error.txt'), e.message); rescue; end
  end
end
