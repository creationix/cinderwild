// Forward pass for pilot.py's fixed 3D denoiser. NHWC with the extra
// spatial axis first (y, z, x, channels). All workspaces are reused.
#include <stdint.h>
#include "product.h"
#include "normalize.h"

#define EXPORT(name) __attribute__((export_name(#name)))
#define CELLS (24*32*32)
#define FINE (CELLS/8)
#define MID (FINE/8)
#define LOW (MID/8)
#define CONV(in,out) ((27*(in)+3)*(out))
#define DOWN(in,out) ((8*(in)+1)*(out))
#define PARAMETERS (8*6+3*24+24*2+24*25+DOWN(6,24)+CONV(27,24)+DOWN(24,36)+\
    CONV(36,36)+DOWN(36,48)+CONV(48,48)+CONV(84,36)+CONV(60,24)+25*60)

static float data[PARAMETERS], block[FINE*60], patch[CELLS*6];
static float fine[FINE*24], middle[MID*36], temp[FINE*27], deep[LOW*48];
static float output[CELLS*7];
static uint8_t grid[CELLS];

EXPORT(weights) float *weights(void) { return data; }
EXPORT(weightBytes) int weightBytes(void) { return sizeof(data); }
EXPORT(tokens) uint8_t *tokens(void) { return grid; }

// Stride two uses a 2x2x2 patch. Stride one uses 3x3x3 with zero
// padding. Width and depth are equal, and width is a multiple of four.
static const float *conv(const float *w, const float *input, float *out,
        int count, int width, int in, int n, int stride) {
    static float rows[4*27*84];
    int pad=stride==1, size=2+pad, k=in*size*size*size;
    int side=width*stride, height=count/(width*width)*stride;
    for (int p=0; p<count; p+=4) {
        int x=(p%width)*stride, z=((p/width)%width)*stride, y=(p/(width*width))*stride;
        float *dest=rows;
        for (int r=0; r<4; r++) {
            int left=x+r*stride-pad;
            int before=left<0, after=left+size>side, length=size-before-after;
            for (int dy=y-pad; dy<y-pad+size; dy++) {
                for (int dz=z-pad; dz<z-pad+size; dz++) {
                    if ((unsigned)dy>=(unsigned)height || (unsigned)dz>=(unsigned)side) {
                        __builtin_memset(dest,0,size*in*sizeof(float));
                    } else {
                        const float *src=input+((dy*side+dz)*side+left+before)*in;
                        if (before) __builtin_memset(dest,0,in*sizeof(float));
                        __builtin_memcpy(dest+before*in,src,length*in*sizeof(float));
                        if (after) __builtin_memset(dest+(size-1)*in,0,in*sizeof(float));
                    }
                    dest+=size*in;
                }
            }
        }
        product(rows,w,n,k,out+p*n);
    }
    return w+n*(k+1);
}

static void join(const float *a, int n, const float *b, int m, int count, int side) {
    for (int p=0; p<count; p++) {
        int q=((p/(side*side)/2)*(side/2)+(p/side%side)/2)*(side/2)+(p%side)/2;
        __builtin_memcpy(block+p*(n+m),a+p*n,n*sizeof(float));
        __builtin_memcpy(block+p*(n+m)+n,b+q*m,m*sizeof(float));
    }
}

EXPORT(predict) float *predict(int family) {
    if ((unsigned)family>=3) return 0;
    const float *w=data;
    int masked=0;
    for (int p=0; p<CELLS; p++) {
        if (grid[p]>7) return 0;
        masked+=grid[p]==7;
        __builtin_memcpy(patch+p*6,w+6*grid[p],6*sizeof(float));
    }
    w+=8*6;
    const float *embedding=w+24*family;
    w+=3*24;
    float time[24], condition[24];
    float fraction=(float)masked/CELLS;
    for (int j=0; j<24; j++) time[j]=silu(w[j]*fraction+w[24+j]);
    w+=48;
    for (int j=0; j<24; j++) {
        float s=w[24*24+j];
        for (int i=0; i<24; i++) s+=time[i]*w[j*24+i];
        condition[j]=s+embedding[j];
    }
    w+=24*25;
    w=conv(w,patch,fine,FINE,16,6,24,2);
    for (int p=0; p<FINE; p++) {
        for (int j=0; j<24; j++) temp[27*p+j]=fine[24*p+j]+condition[j];
        temp[27*p+24]=2.f*(p/256)/11.f-1.f;
        temp[27*p+25]=2.f*(p/16%16)/15.f-1.f;
        temp[27*p+26]=2.f*(p%16)/15.f-1.f;
    }
    w=conv(w,temp,fine,FINE,16,27,24,1);
    w=activate(w,fine,FINE,24);
    w=conv(w,fine,temp,MID,8,24,36,2);
    w=conv(w,temp,middle,MID,8,36,36,1);
    w=activate(w,middle,MID,36);
    w=conv(w,middle,temp,LOW,4,36,48,2);
    w=conv(w,temp,deep,LOW,4,48,48,1);
    w=activate(w,deep,LOW,48);
    join(middle,36,deep,48,MID,8);
    w=conv(w,block,temp,MID,8,84,36,1);
    w=activate(w,temp,MID,36);
    join(fine,24,temp,36,FINE,16);
    w=conv(w,block,fine,FINE,16,60,24,1);
    w=activate(w,fine,FINE,24);

    // A non-overlapping transposed convolution is a linear projection to
    // 8 groups of 7 logits. The last four lanes are only packing padding.
    if (w+60*25!=data+PARAMETERS) return 0;
    for (int p=0; p<FINE; p+=4) {
        float logits[4*60];
        product(fine+24*p,w,60,24,logits);
        int cell=2*(p%16)+64*(p/16%16)+2048*(p/256);
        for (int r=0; r<4; r++) for (int j=0; j<8; j++) {
            int index=cell+2*r+(j&1)+32*((j>>1)&1)+1024*(j>>2);
            __builtin_memcpy(output+7*index,logits+60*r+7*j,7*sizeof(float));
        }
    }
    return output;
}
