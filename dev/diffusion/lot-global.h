// Full-precision GlobalContext and GroupNorm inference for lot.py.
// The weights live after the fixed scratch arena. The loader grows memory
// by the exact number of pages required by the selected architecture.
extern unsigned char __heap_base[];
#define data ((float *)__heap_base)
static int width, hidden, local_only;
#define FINE (width>48 ? 36 : 24)
#define MIDDLE (width>48 ? 60 : 36)
#define DEEP (width>48 ? 96 : 48)
#define NORMALIZERS (2*(5*FINE+3*MIDDLE+3*DEEP))
#define PROJECT(k,n) LAYER(k,n,1)
#define EXCHANGE (4*width+PROJECT(width,3*width)+PROJECT(width,width)+PROJECT(width,hidden)+PROJECT(hidden,width))
#define CONTEXT (width ? PROJECT(8*DEEP,width)+48*width+4*EXCHANGE+2*width+PROJECT(width,8*DEEP) : 0)

EXPORT(configure) int configure(int code) {
    local_only=code==2;
    switch (code) {
        case 1: width=hidden=0; break;
        case 2:
        case 3: width=48; hidden=96; break;
        case 10: width=432; hidden=1548; break;
        case 20: width=624; hidden=2364; break;
        case 30: width=768; hidden=2988; break;
        default: return 0;
    }
    return 1;
}

// Group moments span the complete volume. Accumulate them in doubles
// to avoid cancellation in near-empty regions. Activations stay float32.
static const float *normalize(const float *w, float *x, int count, int n, int groups) {
    int span=n/groups;
    for (int g=0; g<n; g+=span) {
        double sum=0, squares=0;
        for (int i=0; i<count; i++) for (int j=g; j<g+span; j++) {
            double a=x[i*n+j];
            sum+=a;
            squares+=a*a;
        }
        double mean=sum/(count*span);
        float inv=1.f/__builtin_sqrtf((float)(squares/(count*span)-mean*mean)+1e-5f);
        for (int i=0; i<count; i++) for (int j=g; j<g+span; j++) {
            int p=i*n+j;
            x[p]=(x[p]-(float)mean)*inv*w[j]+w[n+j];
        }
    }
    return w+2*n;
}

static const float *layer_norm(const float *w, const float *x, float *out) {
    for (int p=0; p<48; p++) {
        float *row=out+p*width;
        __builtin_memcpy(row,x+p*width,width*sizeof(float));
        normalize(w,row,1,width,1);
    }
    return w+2*width;
}

static const float *dense(const float *w, const float *x, float *out, int k, int n) {
    for (int p=0; p<48; p+=4) product(x+p*k,w,n,k,out+p*n);
    return w+PROJECT(k,n);
}

// qkv is [48 positions, 3, heads, 48 channels].
static void attention(const float *qkv, float *out) {
    int row=3*width;
    for (int i=0; i<48; i++) for (int head=0; head<width; head+=48) {
        const float *q=qkv+i*row+head;
        float *y=out+i*width+head;
        if (local_only) {
            for (int j=0; j<48; j++) y[j]=silu(q[j])*q[width+j]+q[2*width+j];
            continue;
        }
        float logits[48], largest=-__builtin_inff(), sum=0;
        for (int j=0; j<48; j++) {
            const float *k=qkv+j*row+width+head;
            float dot=0;
            for (int h=0; h<48; h++) dot+=q[h]*k[h];
            logits[j]=dot*.14433756729740643f;
            if (logits[j]>largest) largest=logits[j];
        }
        for (int j=0; j<48; j++) sum+=(logits[j]=(float)exponential(logits[j]-largest));
        __builtin_memset(y,0,48*sizeof(float));
        for (int j=0; j<48; j++) {
            const float *v=qkv+j*row+2*width+head;
            float weight=logits[j]/sum;
            for (int h=0; h<48; h++) y[h]+=weight*v[h];
        }
    }
}

static int position(int i, int j) {
    // 3 x 4 x 4 tokens in y,z,x order. Each flattens a 2 x 2 x 2
    // group of cells from the 6 x 8 x 8 bottleneck, channels last.
    return (i/16*2+j/4)*64+(i/4%4*2+j/2%2)*8+(i%4)*2+j%2;
}

static const float *exchange(const float *w, float *low, float *scratch) {
    if (!width) return w;
    const int size=48*width, n=DEEP;
    // Max workspace 3*48*768 + 48*2988, in the unused end of the logit buffer.
    float *x=scratch, *norm=x+size, *y=norm+size, *tmp=y+size;
    for (int i=0; i<48; i++) for (int j=0; j<8; j++)
        __builtin_memcpy(tmp+(8*i+j)*n,low+position(i,j)*n,n*sizeof(float));
    w=dense(w,tmp,x,8*n,width);
    for (int j=0; j<size; j++) x[j]+=w[j];
    w+=size;
    for (int i=0; i<4; i++) {
        w=layer_norm(w,x,norm);
        w=dense(w,norm,tmp,width,3*width);
        attention(tmp,y);
        w=dense(w,y,norm,width,width);
        for (int j=0; j<size; j++) x[j]+=norm[j];
        w=layer_norm(w,x,norm);
        w=dense(w,norm,tmp,width,hidden);
        for (int j=0; j<48*hidden; j++) tmp[j]=silu(tmp[j]);
        w=dense(w,tmp,y,hidden,width);
        for (int j=0; j<size; j++) x[j]+=y[j];
    }
    w=layer_norm(w,x,norm);
    w=dense(w,norm,tmp,width,8*n);
    for (int i=0; i<48; i++) for (int j=0; j<8; j++) {
        float *dest=low+position(i,j)*n;
        for (int c=0; c<n; c++) dest[c]+=tmp[(8*i+j)*n+c];
    }
    return w;
}
