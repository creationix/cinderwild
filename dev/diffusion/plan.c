// Dense denoisers for house and landmark plans. Keep the double precision
// and summation order of the JS reference so a saved seed stays identical.
#define EXPORT(name) __attribute__((export_name(#name)))
#define MAX 256
#define SIZE (MAX*97 + 97*96 + 97*MAX)
static double parameters[SIZE], inputs[MAX], a[96], b[96], output[MAX];

EXPORT(weights) double *weights(void) { return parameters; }
EXPORT(features) double *features(void) { return inputs; }
EXPORT(capacity) int capacity(void) { return SIZE; }

// Input-major weights, preceded by the bias vector for each layer.
static double *linear(double *w, const double *input, int n, double *out, int m, int relu) {
    __builtin_memcpy(out,w,m*sizeof(double));
    w+=m;
    for (int i=0; i<n; i++, w+=m) {
        if (input[i]==0.) continue;
        for (int j=0; j<m; j++) out[j]+=w[j]*input[i];
    }
    if (relu) for (int j=0; j<m; j++) if (out[j]<0.) out[j]=0.;
    return w;
}

EXPORT(predict) double *predict(int n, int m) {
    if (n<=0 || n>MAX || m<=0 || m>MAX) return 0;
    double *w=linear(parameters,inputs,n,a,96,1);
    w=linear(w,a,96,b,96,1);
    linear(w,b,96,output,m,0);
    return output;
}
