import 'dart:io';
import 'package:drift/native.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:siyu/store.dart';

void main() {
  test('SQLite lookup and personal data use separate files', () async {
    final dir = await Directory.systemTemp.createTemp('siyu_test');
    final db = Store(NativeDatabase(await File('assets/dictionary.db').copy('${dir.path}/test.db')));
    try {
      await db.attachProfile('${dir.path}/user.db');
      final params = <String, dynamic>{
        'action':'find','term':'xuesheng','kind':'','min':0,'lang':'','rad':'',
        'n':0,'part':'','member':'','region':'','limit':20,
      };
      final words = await db.findRecords(params);
      expect(words.first['id'], 'w:學生');
      final variants = await db.findRecords({...params, 'term':'', 'region':'j', 'rad':'立', 'n':10});
      expect(variants.first['id'],'c:龍');
      final terms = await db.findRecords({...params,'term':'','member':'学學'});
      expect(terms.map((e)=>e['id']),contains('w:學生'));
      await db.request({'action':'save','body':'{"theme":"china"}'});
      final initial = await db.request({'action':'init'}) as Map;
      expect(initial['body'],'{"theme":"china"}');
      expect(await File('${dir.path}/user.db').exists(),isTrue);
    } finally {
      await db.close();
      await dir.delete(recursive:true);
    }
  });
}
