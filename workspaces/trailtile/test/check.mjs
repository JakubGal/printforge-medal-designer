// Shared by the tests: prints one line per check and ends with an error code when one fails.
let bad = 0, all = 0;
export const check = (name, ok, more = '') => { all++; if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', name, more); return ok; };
export const throws = (name, fn, like) => { try { fn(); check(name, false, 'nothing was reported'); } catch (e) { check(name, like.test(e.message), e.message); } };
export const rejects = async (name, fn, like) => { try { await fn(); check(name, false, 'nothing was reported'); } catch (e) { check(name, like.test(e.message), e.message); } };
export const end = () => { console.log(!all ? 'Nothing was checked: there is no such test' : bad ? `${bad} of ${all} checks failed` : `All ${all} checks passed`); process.exit(bad || !all ? 1 : 0); };
