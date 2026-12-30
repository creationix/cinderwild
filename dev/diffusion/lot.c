// LotModel in lot.py. Every 2x2x2 patch has eight separate input
// embeddings and eight separate twelve-way output distributions.
#include <stdint.h>
#ifndef GLOBAL_CONTEXT
#define LINEAR_ONLY
#endif
#include "product.h"

#define EXPORT(name) __attribute__((export_name(#name)))
#define CELLS (48*64*64)
#define HIGH (CELLS/8)
#define MID (HIGH/8)
#define LOW (MID/8)
#define LAYER(n,m,k) (((n)*(k)+1)*(m))
#ifdef GLOBAL_CONTEXT
#include "lot-global.h"
static float high[HIGH*36], mid[MID*60], low[LOW*96];
#define ROW_MAX 156
#else
#define NORMALIZERS 0
#define CONTEXT 0
#define FINE 24
#define MIDDLE 36
#define DEEP 48
#define ROW_MAX 84
static float high[HIGH*FINE], mid[MID*MIDDLE], low[LOW*DEEP];
#endif
#define PARAMS (2*13*3+7*FINE+LAYER(54,FINE,1)+2*LAYER(FINE,FINE,9)+2*LAYER(FINE,FINE,3)+\
    LAYER(FINE,MIDDLE,8)+LAYER(MIDDLE,MIDDLE,27)+LAYER(MIDDLE,DEEP,8)+2*LAYER(DEEP,DEEP,27)+\
    LAYER((MIDDLE+DEEP),MIDDLE,27)+LAYER(MIDDLE,FINE,1)+LAYER(FINE,96,1)+13*12+NORMALIZERS+CONTEXT)
#ifndef GLOBAL_CONTEXT
static float data[PARAMS];
#endif
static uint8_t grid[CELLS], shell[CELLS];
// Reuse the space for the final logits during convolution.
static float output[CELLS*12];
#define SCRATCH output
#define TEMP (output+HIGH*FINE)
EXPORT(weights) float *weights(void) { return data; }
EXPORT(weightBytes) int weightBytes(void) { return PARAMS*sizeof(float); }
EXPORT(tokens) uint8_t *tokens(void) { return grid; }
EXPORT(hint) uint8_t *hint(void) { return shell; }

static int cell(int p, int sub) {
    return ((p/1024)*2+(sub>>2))*4096+((p/32%32)*2+(sub>>1&1))*64+(p%32)*2+(sub&1);
}

static void activate(float *out, const float *residual, int count) {
    v128_t factor=wasm_f32x4_splat(.125f);
    for (int i=0; i<count; i+=4) {
        v128_t x=wasm_v128_load(out+i);
        x=wasm_f32x4_max(x,wasm_f32x4_mul(factor,x));
        if (residual) x=wasm_f32x4_add(x,wasm_v128_load(residual+i));
        wasm_v128_store(out+i,x);
    }
}

// Supports a horizontal 3x3, vertical 3x1, full 3x3x3, or stride-2 layer.
// Pilot weights fold BatchNorm into each convolution. The larger runs
// apply six-group normalization to its output before the activation.
static const float *layer(const float *w, const float *in, float *out,
        int count, int size, int n, int m, int h, int k, const float *residual) {
    static float rows[4*27*ROW_MAX];
    const int stride=k==2 ? 2 : 1, cols=h*k*k*n;
    const int side=size*stride, height=(count/(size*size))*stride;
    for (int p=0; p<count; p+=4) {
        float *dest=rows;
        for (int i=p; i<p+4; i++) {
            int x=i%size*stride-(k==3), z0=i/size%size*stride-(k==3), y0=i/(size*size)*stride-(h==3);
            for (int y=y0; y<y0+h; y++) for (int z=z0; z<z0+k; z++) {
                if ((unsigned)y>=(unsigned)height || (unsigned)z>=(unsigned)side) {
                    __builtin_memset(dest,0,k*n*sizeof(float));
                } else {
                    int left=x<0, right=x+k>side;
                    if (left) __builtin_memset(dest,0,n*sizeof(float));
                    __builtin_memcpy(dest+left*n,in+((y*side+z)*side+x+left)*n,(k-left-right)*n*sizeof(float));
                    if (right) __builtin_memset(dest+(k-1)*n,0,n*sizeof(float));
                }
                dest+=k*n;
            }
        }
        product(rows,w,m,cols,out+p*m);
    }
    w+=m*(cols+1);
#ifdef GLOBAL_CONTEXT
    w=normalize(w,out,count,m,6);
#endif
    activate(out,residual,count*m);
    return w;
}

static int parent(int p, int size) {
    int half=size/2;
    return (p/(size*size*2)*half+p/size%size/2)*half+(p%size)/2;
}

EXPORT(predict) float *predict(int kind) {
    if ((unsigned)kind>4) return 0;
    const float *w=data;
    int masks=0;
    for (int i=0; i<CELLS; i++) {
        if (grid[i]>12 || shell[i]>12) return 0;
        masks+=grid[i]==12;
    }
    const float *embedding=w, *hint=w+39;
    w+=78;
    const int f=FINE, m=MIDDLE, d=DEEP;
    float t=(float)masks/CELLS, condition[36];
    for (int j=0; j<f; j++) condition[j]=w[f*kind+j]+(w[5*f+2*j]*t+w[5*f+2*j+1]*(t*t));
    w+=7*f;
    for (int p=0; p<HIGH; p+=4) {
        float rows[4*54];
        for (int r=0; r<4; r++) {
            int i=p+r;
            float *x=rows+r*54;
            for (int j=0; j<8; j++) {
                int a=cell(i,j);
                __builtin_memcpy(x+j*3,embedding+3*grid[a],3*sizeof(float));
                __builtin_memcpy(x+24+j*3,hint+3*shell[a],3*sizeof(float));
            }
            x[48]=(i/1024)/12.f-1.f;
            x[49]=(i/32%32)/16.f-1.f;
            x[50]=(i%32)/16.f-1.f;
            for (int j=0; j<3; j++) x[51+j]=(i/1024)%3==j;
        }
        product(rows,w,f,54,high+f*p);
        for (int j=0; j<4*f; j++) high[f*p+j]+=condition[j%f];
    }
    activate(high,0,HIGH*f);
    w+=55*f;
    w=layer(w,high,SCRATCH,HIGH,32,f,f,1,3,0);
    w=layer(w,SCRATCH,TEMP,HIGH,32,f,f,3,1,high);
    __builtin_memcpy(high,TEMP,HIGH*f*sizeof(float));
    w=layer(w,high,mid,MID,16,f,m,2,2,0);
    w=layer(w,mid,SCRATCH,MID,16,m,m,3,3,mid);
    __builtin_memcpy(mid,SCRATCH,MID*m*sizeof(float));
    w=layer(w,mid,low,LOW,8,m,d,2,2,0);
    w=layer(w,low,SCRATCH,LOW,8,d,d,3,3,low);
#ifdef GLOBAL_CONTEXT
    w=exchange(w,SCRATCH,TEMP);
#endif
    w=layer(w,SCRATCH,low,LOW,8,d,d,3,3,SCRATCH);
    for (int p=0; p<MID; p++) {
        __builtin_memcpy(SCRATCH+(m+d)*p,mid+m*p,m*sizeof(float));
        __builtin_memcpy(SCRATCH+(m+d)*p+m,low+d*parent(p,16),d*sizeof(float));
    }
    w=layer(w,SCRATCH,mid,MID,16,m+d,m,3,3,0);
    w=layer(w,mid,TEMP,MID,16,m,f,1,1,0);
    for (int p=0; p<HIGH; p++) {
        const float *added=TEMP+parent(p,32)*f;
        for (int j=0; j<f; j++) SCRATCH[p*f+j]=high[p*f+j]+added[j];
    }
    w=layer(w,SCRATCH,TEMP,HIGH,32,f,f,1,3,0);
    w=layer(w,TEMP,SCRATCH,HIGH,32,f,f,3,1,high);
    __builtin_memcpy(high,SCRATCH,HIGH*f*sizeof(float));
    const float *prior=w+(f+1)*96;
    if (prior+13*12!=data+PARAMS) return 0;
    for (int p=0; p<HIGH; p+=4) {
        float logits[4*96];
        product(high+f*p,w,96,f,logits);
        for (int i=0; i<32; i++) {
            int a=cell(p+i/8,i%8);
            for (int j=0; j<12; j++) output[a*12+j]=logits[i*12+j]+prior[shell[a]*12+j];
        }
    }
    return output;
}
