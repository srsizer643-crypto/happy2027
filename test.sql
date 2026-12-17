-- test.sql | شغّله بعد setup.sql. مش بيسيب أي بيانات في القاعدة.
create or replace function pg_temp.run_tests() returns text language plpgsql as $$
declare a jsonb; b jsonb; r jsonb;
begin
  begin
    perform set_config('request.headers','{"cf-connecting-ip":"test-ip"}',true);
    assert private.add_message('أحمد','K7QM-4XPD','GOKU','أهلا [اسم الصديق]',1)='ok', 'T1 إنشاء';
    assert private.add_message('أحمد','ZT8R-2MNB','سارة','رسالة تانية',2)='ok', 'T2 نفس الاسم بكود مختلف';
    b := public.open_message('أحمد','ZT8R-2MNB');
    a := public.open_message('  احمد ','k7qm 4xpd');
    assert a->>'sender'='GOKU' and a->>'body'='أهلا أحمد', 'T3 الرسالة الأولى';
    assert b->>'sender'='سارة' and b->>'body'='رسالة تانية', 'T4 الرسالة التانية';
    assert public.open_message('محمد','K7QM-4XPD')->>'error'='not_found', 'T5 اسم غلط';
    assert public.open_message('أحمد','K7QM-4XPX')->>'error'='not_found', 'T6 كود غلط';
    assert private.add_message('أحمد','12345678','x','y',1)='weak_code', 'T7 كود ضعيف';
    assert private.add_message('Ahmed','2027AHMED','x','y',1)='weak_code', 'T8 سنة+اسم';
    assert private.add_message('أحمد','K7QM4XPD','x','y',1)='code_taken', 'T9 كود مكرر';
    assert private.add_message('علي','H4WN-9QKD','x',repeat('ا',601),1)='invalid_input', 'T10 نص طويل';
    assert private.add_message('علي','H4WN-9QKD','x','y',6)='invalid_input', 'T11 تصميم غلط';
    r := public.create_message((a->>'ticket')::uuid,'منى','P3VX-8LTR','أحمد','من أحمد لمنى',5);
    assert (r->>'ok')::boolean, 'T12 المستلم ينشئ رسالة';
    assert public.open_message('منى','P3VX-8LTR')->>'sender'='أحمد', 'T13 فتح رسالة السلسلة';
    assert public.create_message(gen_random_uuid(),'x','P3VX-8LTR','x','y',1)->>'error'='bad_ticket', 'T14 تصريح مزيف';
    for i in 1..9 loop
      r := public.create_message((a->>'ticket')::uuid,'هنا','M6DF-3JQ'||i,'أحمد','y',1);
      assert (r->>'ok')::boolean and (r->>'remaining')::int = 9-i, 'T15 العداد';
    end loop;
    assert public.create_message((a->>'ticket')::uuid,'عمر','B2NK-7YTU','أحمد','y',1)->>'error'='limit_reached', 'T15 حد الإنشاء';
    for i in 1..3 loop perform public.open_message('أحمد','WRONG-'||i); end loop;
    assert public.open_message('أحمد','K7QM-4XPD')->>'error'='too_many_attempts', 'T16 حد المحاولات';
    assert not has_schema_privilege('anon','private','usage'), 'T17 الجداول مقفولة';
    assert has_function_privilege('anon','public.open_message(text,text)','execute'), 'T18 صلاحية الفتح';
    raise exception 'rollback';
  exception when raise_exception then
    if sqlerrm <> 'rollback' then raise; end if;
  end;
  return '✅ PASS: كل الاختبارات الـ18 نجحت';
end $$;
select pg_temp.run_tests();
