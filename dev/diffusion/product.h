#include <wasm_simd128.h>

#ifndef LINEAR_ONLY
__attribute__((import_module("math"), import_name("exp"))) double exponential(double);
static float silu(float x) { return x/(1.f + (float)exponential(-x)); }
#endif

// Each microkernel reads the same dozen adjacent output weights for
// four spatial locations. Keep all twelve vector accumulators in registers.
static void product(const float *input, const float *weights, int n, int k, float *out) {
    const float *bias = weights+n*k;
    for (int j=0; j<n; j+=12) {
        v128_t a=wasm_v128_load(bias+j), b=wasm_v128_load(bias+j+4), c=wasm_v128_load(bias+j+8);
        v128_t d=a, e=b, f=c, g=a, h=b, i=c, l=a, m=b, o=c;
        const float *w=weights+j*k;
        for (int r=0; r<k; r++, w+=12) {
            v128_t x=wasm_v128_load(w), y=wasm_v128_load(w+4), z=wasm_v128_load(w+8);
            #define UPDATE(u,v,t,row) { \
                v128_t s=wasm_f32x4_splat(input[(row)*k+r]); \
                u=wasm_f32x4_add(u,wasm_f32x4_mul(x,s)); \
                v=wasm_f32x4_add(v,wasm_f32x4_mul(y,s)); \
                t=wasm_f32x4_add(t,wasm_f32x4_mul(z,s)); \
            }
            UPDATE(a,b,c,0)
            UPDATE(d,e,f,1)
            UPDATE(g,h,i,2)
            UPDATE(l,m,o,3)
            #undef UPDATE
        }
        #define STORE(u,v,t,row) { \
            float *p=out+(row)*n+j; \
            wasm_v128_store(p,u); wasm_v128_store(p+4,v); wasm_v128_store(p+8,t); \
        }
        STORE(a,b,c,0)
        STORE(d,e,f,1)
        STORE(g,h,i,2)
        STORE(l,m,o,3)
        #undef STORE
    }
}
