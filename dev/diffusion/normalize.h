// GroupNorm across channels AND the full spatial extent, then SiLU.
// Accumulate the moments in doubles to avoid roundoff on uniform inputs.
static const float *activate(const float *w, float *x, int count, int n) {
    int channels=n/4;
    for (int group=0; group<n; group+=channels) {
        double sum=0, total=0;
        for (int p=0; p<count; p++) for (int c=group; c<group+channels; c++) {
            double value=x[p*n+c];
            sum+=value;
            total+=value*value;
        }
        double mean=sum/(count*channels);
        float inv=1.f/__builtin_sqrtf((float)(total/(count*channels)-mean*mean)+1e-5f);
        for (int p=0; p<count; p++) for (int c=group; c<group+channels; c++) {
            int index=p*n+c;
            x[index]=silu((x[index]-(float)mean)*inv*w[c]+w[n+c]);
        }
    }
    return w+2*n;
}
