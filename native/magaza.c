/* Store'dan kurulan EkipmanHub'ın kendi güncellemesi. Yalnızca Microsoft'un StoreContext arayüzünü çağırır; kendisi dosya indirmez.
 * magaza.exe bak              -> "yok" ya da "var"
 * magaza.exe kur <pencere no> -> "yuzde N" satırları, sonunda "tamam" | "vazgecti" | "hata"
 * Sıra numaraları ve kimlikler Microsoft'un windows-rs 0.58 bağlamalarından alındı. İkisi (iterable, progress) WinRT kuralıyla hesaplandı. */
#ifndef LIB /* denemede sahte kitaplık verilir */
#define LIB LoadLibraryExW(L"combase.dll", NULL, LOAD_LIBRARY_SEARCH_SYSTEM32)
#endif
#include <windows.h>
#include <stdio.h>
#include <stdlib.h>
typedef void *HStr;
typedef struct { HStr name; UINT64 size, got; double part, total; INT32 state; } Status;
#define VT(o) (*(void ***)(o))
#define CALL(o, n, types, ...) (((HRESULT(WINAPI *) types)VT(o)[n])(o, ##__VA_ARGS__))
static const GUID CTX_STATICS = {0x9c06ee5f, 0x15c0, 0x4e72, {0x93, 0x30, 0xd6, 0x19, 0x1c, 0xeb, 0xd1, 0x9c}};
static const GUID INIT_WINDOW = {0x3e68d4bd, 0x7135, 0x4d10, {0x80, 0x18, 0x9f, 0xb6, 0xd9, 0xf3, 0x3f, 0xa1}};
static const GUID ASYNC_INFO = {0x00000036, 0, 0, {0xc0, 0, 0, 0, 0, 0, 0, 0x46}};
static const GUID UNKNOWN = {0, 0, 0, {0xc0, 0, 0, 0, 0, 0, 0, 0x46}};
static const GUID AGILE = {0x94ea2b94, 0xe9cc, 0x49e0, {0xc0, 0xff, 0xee, 0x64, 0xca, 0x8f, 0x5b, 0x90}};
static const GUID ITERABLE = {0x6b076c51, 0x849e, 0x5ec5, {0xae, 0xd5, 0x9b, 0x05, 0x85, 0x59, 0x19, 0x02}};
static const GUID PROGRESS = {0x961260f1, 0x7352, 0x5edf, {0x96, 0x66, 0x1f, 0x9a, 0x0a, 0x8e, 0xe4, 0x77}};

static void say(const char *s) { puts(s); fflush(stdout); }
static HRESULT WINAPI p_qi(void *me, const GUID *id, void **out) {
  if (IsEqualGUID(id, &UNKNOWN) || IsEqualGUID(id, &AGILE) || IsEqualGUID(id, &PROGRESS)) { *out = me; return S_OK; }
  *out = NULL; return E_NOINTERFACE;
}
static ULONG WINAPI p_ref(void *me) { (void)me; return 1; } /* program boyunca yaşar */
static HRESULT WINAPI p_call(void *me, void *job, Status s) { /* 8 bayttan büyük yapı: x64'te kopyasının adresi gelir, derleyici halleder */
  static LONG last = -1; double p = s.part; LONG n; (void)me; (void)job;
  p = p > 1 ? 1 : p > 0 ? p : 0;
  n = (LONG)(p * 100); if (InterlockedExchange(&last, n) != n) { printf("yuzde %ld\n", n); fflush(stdout); }
  return S_OK;
}
static void *p_vt[] = {p_qi, p_ref, p_ref, p_call};
static void *p_obj = p_vt;

/* İş bitene kadar bekler. */
static HRESULT finish(void *job) {
  void *info; INT32 state = 0; HRESULT code = E_FAIL, h = CALL(job, 0, (void *, const GUID *, void **), &ASYNC_INFO, &info);
  if (FAILED(h)) return h;
  for (;;) { h = CALL(info, 7, (void *, INT32 *), &state); if (FAILED(h)) return h; if (state) break; Sleep(150); }
  if (state == 1) return S_OK;
  if (state == 2) return HRESULT_FROM_WIN32(ERROR_CANCELLED);
  CALL(info, 8, (void *, HRESULT *), &code); return FAILED(code) ? code : E_FAIL;
}
static HRESULT run(HWND window, const char **answer) {
  static const WCHAR NAME[] = L"Windows.Services.Store.StoreContext";
  HMODULE lib = LIB; HRESULT h; HStr name;
  void *statics, *store, *job, *list, *items, *init, *result; UINT32 n = 0; INT32 state = -1;
  if (!lib) return E_NOTIMPL;
  HRESULT(WINAPI * ro_init)(int) = (void *)GetProcAddress(lib, "RoInitialize");
  HRESULT(WINAPI * ro_get)(HStr, const GUID *, void **) = (void *)GetProcAddress(lib, "RoGetActivationFactory");
  HRESULT(WINAPI * str_new)(const WCHAR *, UINT32, HStr *) = (void *)GetProcAddress(lib, "WindowsCreateString");
  if (!ro_init || !ro_get || !str_new) return E_NOTIMPL;
#define TRY(x) if (FAILED(h = (x))) return h
  TRY(ro_init(1)); TRY(str_new(NAME, ARRAYSIZE(NAME) - 1, &name)); TRY(ro_get(name, &CTX_STATICS, &statics));
  TRY(CALL(statics, 6, (void *, void **), &store)); if (!store) return E_POINTER;
  TRY(CALL(store, 23, (void *, void **), &job)); TRY(finish(job)); TRY(CALL(job, 8, (void *, void **), &list)); if (!list) return E_POINTER;
  TRY(CALL(list, 7, (void *, UINT32 *), &n)); if (!n) { *answer = "yok"; return S_OK; }
  if (!window) { *answer = "var"; return S_OK; }
  /* Windows'un onay penceresi uygulamanın penceresine bağlı açılır. */
  TRY(CALL(store, 0, (void *, const GUID *, void **), &INIT_WINDOW, &init)); TRY(CALL(init, 3, (void *, HWND), window));
  TRY(CALL(list, 0, (void *, const GUID *, void **), &ITERABLE, &items));
  TRY(CALL(store, 25, (void *, void *, void **), items, &job)); CALL(job, 6, (void *, void *), &p_obj); /* yüzde gelmese de kurulum sürer */
  TRY(finish(job)); TRY(CALL(job, 10, (void *, void **), &result)); if (!result) return E_POINTER;
  TRY(CALL(result, 6, (void *, INT32 *), &state)); *answer = state == 3 ? "tamam" : state == 4 ? "vazgecti" : "hata"; return S_OK;
}
int main(int argc, char **argv) {
  const char *answer = "hata"; HWND window = NULL; HRESULT h;
  if (argc == 3 && !strcmp(argv[1], "kur")) { window = (HWND)(INT_PTR)_strtoi64(argv[2], NULL, 10); if (!IsWindow(window)) { say("hata"); return 1; } }
  else if (argc != 2 || strcmp(argv[1], "bak")) { say("hata"); return 1; }
  h = run(window, &answer);
  if (h == HRESULT_FROM_WIN32(ERROR_CANCELLED)) answer = "vazgecti"; else if (FAILED(h)) { printf("kod 0x%08lx\n", (unsigned long)h); answer = "hata"; }
  say(answer); return 0;
}
