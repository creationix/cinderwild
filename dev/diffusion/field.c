// Velocity prediction for a 24 x 24 signed footprint + roof field.
// The first four input values at each site are all generated from noise.
// Append (z,x) coordinates here to match SurfaceModel.forward.
#include <stdint.h>
#include "product.h"
#include "normalize.h"

#define EXPORT(name) __attribute__((export_name(#name)))
#define AREA 576
#define CONV(m,n,k) ((n)*((m)*(k)*(k)+1+24+2))
#define PARAMS (CONV(6,36,3)+CONV(36,36,3)+CONV(36,48,2)+CONV(48,48,3)+\
    CONV(48,60,2)+2*CONV(60,60,3)+CONV(108,48,3)+CONV(84,36,3)+CONV(36,36,3)+4*37)

static float weightsData[PARAMS], tags[24], field[AREA*4];
static float high[AREA*36], mid[144*48], low[36*60], scratch[AREA*36];
static float together[AREA*84], output[AREA*4];
EXPORT(weights) float *weights(void) { return weightsData; }
EXPORT(weightBytes) int weightBytes(void) { return sizeof(weightsData); }
EXPORT(input) float *input(void) { return field; }
EXPORT(condition) float *condition(void) { return tags; }

static const float *layer(const float *w, const float *x, float *y, int size,
        int n, int m, int stride, int residual) {
    static float rows[4*9*108];
    const int side=size*stride, pad=stride==1, k=2+pad, cols=k*k*n;
    for (int p=0; p<size*size; p+=4) {
        float *dest=rows;
        for (int i=p; i<p+4; i++) {
            int z0=(i/size)*stride-pad, x0=(i%size)*stride-pad;
            for (int z=z0; z<z0+k; z++) {
                if ((unsigned)z>=(unsigned)side) __builtin_memset(dest,0,k*n*sizeof(float));
                else {
                    int before=x0<0, after=x0+k>side;
                    if (before) __builtin_memset(dest,0,n*sizeof(float));
                    __builtin_memcpy(dest+before*n, x+(z*side+x0+before)*n, (k-before-after)*n*sizeof(float));
                    if (after) __builtin_memset(dest+(k-1)*n,0,n*sizeof(float));
                }
                dest+=k*n;
            }
        }
        product(rows,w,m,cols,y+p*m);
    }
    w+=m*(cols+1);
    for (int c=0; c<m; c++) {
        float sum=0.f;
        for (int j=0; j<24; j++) sum+=w[c*24+j]*tags[j];
        for (int p=0; p<size*size; p++) y[p*m+c]+=sum;
    }
    w=activate(w+m*24,y,size*size,m);
    if (residual) for (int p=0; p<size*size*m; p++) y[p]+=x[p];
    return w;
}

static void join(const float *x, int n, const float *y, int m, int side) {
    for (int p=0; p<side*side; p++) {
        int q=p/(2*side)*(side/2)+(p%side)/2;
        __builtin_memcpy(together+p*(n+m),x+n*p,n*sizeof(float));
        __builtin_memcpy(together+p*(n+m)+n,y+m*q,m*sizeof(float));
    }
}

EXPORT(predict) float *predict(void) {
    const float *w=weightsData;
    for (int p=0; p<AREA; p++) {
        __builtin_memcpy(together+6*p,field+4*p,4*sizeof(float));
        together[6*p+4]=2.f*(p/24)/23.f-1.f;
        together[6*p+5]=2.f*(p%24)/23.f-1.f;
    }
    w=layer(w,together,scratch,24,6,36,1,0);
    w=layer(w,scratch,high,24,36,36,1,1);
    w=layer(w,high,scratch,12,36,48,2,0);
    w=layer(w,scratch,mid,12,48,48,1,1);
    w=layer(w,mid,low,6,48,60,2,0);
    w=layer(w,low,scratch,6,60,60,1,1);
    w=layer(w,scratch,low,6,60,60,1,1);
    join(mid,48,low,60,12);
    w=layer(w,together,mid,12,108,48,1,0);
    join(high,36,mid,48,24);
    w=layer(w,together,scratch,24,84,36,1,0);
    w=layer(w,scratch,high,24,36,36,1,1);
    if (w+4*37!=weightsData+PARAMS) return 0;
    for (int p=0; p<AREA; p++) for (int j=0; j<4; j++) {
        float v=w[4*36+j];
        for (int i=0; i<36; i++) v+=w[j*36+i]*high[p*36+i];
        output[p*4+j]=v;
    }
    return output;
}
