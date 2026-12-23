using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text;
#if !NET8_0
using System.Drawing;
using System.Threading.Tasks;
using System.Windows.Forms;
#endif

namespace MayhemPocket.AramHex
{
    internal static class Program
    {
        private sealed class UpdateResult
        {
            internal int Code;
            internal string Message;
            internal UpdateResult(int code, string message) { Code = code; Message = message; }
        }
        private static string Option(string[] args, string name, string fallback)
        {
            var position = Array.IndexOf(args, name);
            if (position < 0) return fallback;
            if (position + 1 >= args.Length || args[position + 1].StartsWith("--", StringComparison.Ordinal)) throw new ArgumentException(name + " 경로가 필요합니다.");
            return args[position + 1];
        }
        private static void Open(string root)
        {
            var path = Path.Combine(root, "index.html");
            if (!File.Exists(path)) return;
#if NET8_0
            Process.Start(new ProcessStartInfo(path) { UseShellExecute = true });
#else
            var chrome = new[] {
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Google\Chrome\Application\chrome.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Google\Chrome\Application\chrome.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Google\Chrome\Application\chrome.exe")
            }.FirstOrDefault(File.Exists);
            if (chrome != null) Process.Start(new ProcessStartInfo(chrome, "\"" + new Uri(path).AbsoluteUri + "\"") { UseShellExecute = false });
            else Process.Start(new ProcessStartInfo(path) { UseShellExecute = true });
#endif
        }
        private static void Log(string root, string text)
        {
            try
            {
                var path = Path.Combine(root, "cache", "update.log");
                Directory.CreateDirectory(Path.GetDirectoryName(path));
                File.AppendAllText(path, DateTime.Now.ToString("s") + " " + text + Environment.NewLine, new UTF8Encoding(false));
            }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }

        private static UpdateResult Run(string root, string web, string[] args, Action<string> report)
        {
            try
            {
                Directory.CreateDirectory(root);
                FileStream guard;
                try { guard = new FileStream(Path.Combine(root, "update.lock"), FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.None); }
                catch (IOException)
                {
                    // An already installed page remains available during a refresh.
                    if (args.Contains("--open-only") && File.Exists(Path.Combine(root, "index.html")))
                        return new UpdateResult(0, "저장된 화면 열기");
                    return new UpdateResult(2, "다른 데이터 갱신이 진행 중입니다.");
                }
                using (guard)
                {
                    report("정적 화면 파일 확인 중…");
                    Updater.InstallWeb(web, root);
                    if (args.Contains("--open-only")) return new UpdateResult(0, "저장된 화면 열기");
#if NET8_0 || ARAMHEX_TEST
                    var fixture = Option(args, "--fixture", null);
                    using (ISource source = fixture == null ? (ISource)new PublicSource() : new FixtureSource(fixture, Option(args, "--fail-url", "")))
#else
                    using (ISource source = new PublicSource())
#endif
                    {
                        var updater = new Updater(root, source, report);
                        var changed = updater.Refresh();
                        var message = (changed ? "데이터 갱신 완료" : "이미 최신 데이터 사용 중") + " · 다운로드 " + updater.Downloads + "건";
                        Log(root, message);
                        return new UpdateResult(0, message);
                    }
                }
            }
            catch (Exception error)
            {
                Log(root, error.ToString());
                var saved = File.Exists(Path.Combine(root, "data", "mayhem-data.js"));
                return new UpdateResult(1, "데이터 갱신 실패. " + (saved ? "저장된 데이터로 실행합니다." : "저장된 데이터가 없습니다.") + "\n" + error.GetBaseException().Message);
            }
        }

#if !NET8_0
        private static UpdateResult RunWithProgress(string root, string web, string[] args)
        {
            UpdateResult result = null;
            using (var form = new Form { Text = "Mayhem Pocket · 데이터 갱신", StartPosition = FormStartPosition.CenterScreen, FormBorderStyle = FormBorderStyle.FixedDialog, MaximizeBox = false, MinimizeBox = false, ClientSize = new Size(440, 142), Font = SystemFonts.MessageBoxFont })
            using (var title = new Label { Text = "칼바람 아수라장 데이터 갱신", AutoSize = true, Location = new Point(18, 18), Font = new Font(SystemFonts.MessageBoxFont, FontStyle.Bold) })
            using (var status = new Label { Text = "갱신 준비 중…", Location = new Point(18, 54), Size = new Size(404, 25) })
            using (var progress = new ProgressBar { Style = ProgressBarStyle.Marquee, Location = new Point(18, 88), Size = new Size(404, 18) })
            {
                form.Controls.Add(title); form.Controls.Add(status); form.Controls.Add(progress);
                form.Shown += async delegate
                {
                    result = await Task.Run(() => Run(root, web, args, message =>
                    {
                        if (!form.IsDisposed && form.IsHandleCreated)
                        {
                            try { form.BeginInvoke(new Action(() => { if (!form.IsDisposed) status.Text = message; })); }
                            catch (InvalidOperationException) { }
                        }
                    }));
                    if (!form.IsDisposed) form.Close();
                };
                Application.Run(form);
            }
            return result ?? new UpdateResult(2, "데이터 갱신 취소");
        }
#endif
        [STAThread]
        private static int Main(string[] args)
        {
            string root, web;
            try
            {
                root = Path.GetFullPath(Option(args, "--root", Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments), "mayhem-pocket", "aramhex")));
                web = Path.GetFullPath(Option(args, "--web", AppDomain.CurrentDomain.BaseDirectory));
            }
            catch (Exception ex) { Console.WriteLine(ex.Message); return 1; }
            try { Console.OutputEncoding = new UTF8Encoding(false); } catch (IOException) { }
            var quiet = args.Contains("--no-browser");
            UpdateResult result;
#if !NET8_0
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            result = quiet || args.Contains("--open-only") ? Run(root, web, args, Console.WriteLine) : RunWithProgress(root, web, args);
            if (!quiet && result.Code != 0) MessageBox.Show(result.Message, "Mayhem Pocket", MessageBoxButtons.OK, MessageBoxIcon.Warning);
#else
            result = Run(root, web, args, Console.WriteLine);
#endif
            Console.WriteLine(result.Message);
            if (!quiet && result.Code != 2)
            {
                try { Open(root); }
                catch (Exception ex) { Log(root, "화면 열기 실패: " + ex.Message); }
            }
            return result.Code;
        }
    }
}
