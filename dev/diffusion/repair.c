// Predict the corrected contents of every vertical column. The training
// code folds batch normalization into the exported weights. No model
// state is mutated and the whole grid is revised simultaneously.
#include <stdint.h>
#include "product.h"

#define EXPORT(name) __attribute__((export_name(#name)))
#define AREA 1024
#define HEIGHT 24
#define CELLS (AREA*HEIGHT)
#define N 60
#define CLASSES 9
#define FEATURES (HEIGHT*4+2)
#define OUTPUTS (HEIGHT*CLASSES)
#define PARAMETERS (7*4+3*N+(FEATURES+1)*N+8*(9*N+1)*N+(N+1)*OUTPUTS)

static float data[PARAMETERS], x[AREA*N], temp[AREA*N], result[CELLS*CLASSES];
static uint8_t grid[CELLS];
EXPORT(weights) float *weights(void) { return data; }
EXPORT(weightBytes) int weightBytes(void) { return sizeof(data); }
EXPORT(tokens) uint8_t *tokens(void) { return grid; }

static const float *layer(const float *w, const float *in, float *out, int d, int skip) {
    float rows[4*9*N], values[4*N];
    for (int p=0; p<AREA; p+=4) {
        float *dest=rows;
        for (int r=p; r<p+4; r++) {
            for (int z=r/32-d; z<=r/32+d; z+=d) {
                for (int col=r%32-d; col<=r%32+d; col+=d) {
                    if ((unsigned)z<32 && (unsigned)col<32)
                        __builtin_memcpy(dest,in+(z*32+col)*N,N*sizeof(float));
                    else __builtin_memset(dest,0,N*sizeof(float));
                    dest+=N;
                }
            }
        }
        product(rows,w,N,9*N,values);
        for (int j=0; j<4*N; j++) {
            int i=p*N+j;
            out[i]=silu(values[j])+(skip ? out[i] : 0.f);
        }
    }
    return w+(9*N+1)*N;
}

EXPORT(predict) float *predict(int family) {
    if ((unsigned)family>=3) return 0;
    const float *bias=data+28+family*N, *w=data+28+3*N;
    for (int p=0; p<AREA; p+=4) {
        float stack[4*FEATURES];
        for (int r=0; r<4; r++) {
            float *v=stack+r*FEATURES;
            for (int y=0; y<HEIGHT; y++) {
                int role=grid[p+r+y*AREA];
                if (role>=7) return 0;
                __builtin_memcpy(v+4*y,data+4*role,4*sizeof(float));
            }
            v[FEATURES-2]=2.f*((p+r)/32)/31.f-1.f;
            v[FEATURES-1]=2.f*((p+r)%32)/31.f-1.f;
        }
        product(stack,w,N,FEATURES,x+p*N);
        for (int r=p; r<p+4; r++) for (int j=0; j<N; j++) x[r*N+j]+=bias[j];
    }
    w+=(FEATURES+1)*N;
    const int dilations[8]={1,1,2,3,2,1,1,1};
    for (int i=0; i<8; i+=2) {
        w=layer(w,x,temp,dilations[i],0);
        w=layer(w,temp,x,dilations[i+1],1);
    }
    for (int p=0; p<AREA; p+=4) {
        float logits[4*OUTPUTS];
        product(x+p*N,w,OUTPUTS,N,logits);
        for (int r=0; r<4; r++) for (int y=0; y<HEIGHT; y++) {
            int id=p+r+y*AREA;
            float *row=result+id*CLASSES;
            __builtin_memcpy(row,logits+(r*HEIGHT+y)*CLASSES,CLASSES*sizeof(float));
            row[grid[id]]+=2.f;
        }
    }
    return result;
}
