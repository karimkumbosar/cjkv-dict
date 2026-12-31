import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'store.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const ProviderScope(child: DictionaryApp()));
}

final storeProvider = FutureProvider<Store>((ref) async {
  final db = await Store.open();
  ref.onDispose(db.close);
  return db;
});

class DictionaryApp extends ConsumerWidget {
  const DictionaryApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final store = ref.watch(storeProvider);
    return MaterialApp(
      title: '四语',
      debugShowCheckedModeBanner: false,
      home: Scaffold(
        backgroundColor: const Color(0xfffaf9f5),
        body: store.when(
          data: (db) => DictionaryView(db: db),
          loading: () => const Center(child: CircularProgressIndicator()),
          error: (error, stack) => Center(child: TextButton(
            onPressed: () => ref.invalidate(storeProvider),
            child: const Text('Не удалось открыть словарь. Повторить'),
          )),
        ),
      ),
    );
  }
}

class DictionaryView extends StatefulWidget {
  const DictionaryView({super.key, required this.db});
  final Store db;

  @override
  State<DictionaryView> createState() => _DictionaryViewState();
}

class _DictionaryViewState extends State<DictionaryView> {
  late final WebViewController web;
  late final Future<void> ready;
  Color background = const Color(0xfffaf9f5);
  bool dark = false;

  @override
  void initState() {
    super.initState();
    web = WebViewController();
    ready = load();
  }

  Future<void> load() async {
    final page = await rootBundle.loadString('assets/view.html');
    await web.setJavaScriptMode(JavaScriptMode.unrestricted);
    await web.setNavigationDelegate(NavigationDelegate(
      onNavigationRequest: (r) => r.url == 'about:blank' || r.url.startsWith('data:text/html')
          ? NavigationDecision.navigate : NavigationDecision.prevent,
    ));
    await web.addJavaScriptChannel('Siyu', onMessageReceived: receive);
    await web.loadHtmlString(page);
  }

  Future<void> receive(JavaScriptMessage message) async {
    final request = jsonDecode(message.message) as Map<String, dynamic>;
    if (request['action'] == 'appearance') {
      final rgb = request['rgb'];
      if (mounted && rgb is int && rgb >= 0 && rgb <= 0xffffff) {
        setState(() {
          background = Color(0xff000000 | rgb);
          dark = request['dark'] == true;
        });
      }
      return;
    }
    final uid = request['uid'] as int;
    if (request['action'] == 'exit') {
      await SystemNavigator.pop();
      return;
    }
    try {
      final result = await widget.db.request(request);
      if (mounted) await web.runJavaScript('window.receive($uid,${jsonEncode(result)},false)');
    } catch (e) {
      debugPrint('Dictionary request: $e');
      if (mounted) await web.runJavaScript('window.receive($uid,null,true)');
    }
  }

  @override
  Widget build(BuildContext context) => PopScope<void>(
    canPop: false,
    onPopInvokedWithResult: (popped, result) {
      if (!popped) web.runJavaScript('if (window.appBack) window.appBack()');
    },
    child: FutureBuilder<void>(
      future: ready,
      builder: (context, state) {
        if (state.hasError) return const Center(child: Text('Не удалось загрузить интерфейс'));
        if (state.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }
        final overlay = dark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark;
        return AnnotatedRegion<SystemUiOverlayStyle>(
          value: overlay.copyWith(
            statusBarColor: background,
            systemNavigationBarColor: background,
            systemNavigationBarIconBrightness: dark ? Brightness.light : Brightness.dark,
          ),
          child: ColoredBox(
            color: background,
            child: SafeArea(child: WebViewWidget(controller: web)),
          ),
        );
      },
    ),
  );
}
