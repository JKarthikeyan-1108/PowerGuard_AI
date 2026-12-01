package com.powerguard.app.ui.utility;

import android.content.Context;
import android.view.LayoutInflater;
import android.view.ViewGroup;

import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;
import androidx.recyclerview.widget.RecyclerView;

import com.powerguard.app.R;
import com.powerguard.app.data.models.UtilityModels;
import com.powerguard.app.databinding.ItemTransformerBinding;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public class TransformerAdapter extends RecyclerView.Adapter<TransformerAdapter.ViewHolder> {

    public interface OnTransformerClickListener {
        void onTransformerClick(@NonNull UtilityModels.TransformerItem transformer);
    }

    private final List<UtilityModels.TransformerItem> items = new ArrayList<>();
    private final OnTransformerClickListener listener;

    public TransformerAdapter(@NonNull OnTransformerClickListener listener) {
        this.listener = listener;
    }

    public void submitList(@NonNull List<UtilityModels.TransformerItem> newItems) {
        List<UtilityModels.TransformerItem> copy = new ArrayList<>(newItems);
        int oldSize = items.size();
        items.clear();
        if (oldSize > 0) {
            notifyItemRangeRemoved(0, oldSize);
        }
        items.addAll(copy);
        if (!copy.isEmpty()) {
            notifyItemRangeInserted(0, copy.size());
        }
    }

    @NonNull
    @Override
    public ViewHolder onCreateViewHolder(@NonNull ViewGroup parent, int viewType) {
        ItemTransformerBinding binding = ItemTransformerBinding.inflate(
                LayoutInflater.from(parent.getContext()), parent, false);
        return new ViewHolder(binding);
    }

    @Override
    public void onBindViewHolder(@NonNull ViewHolder holder, int position) {
        UtilityModels.TransformerItem t = items.get(position);
        Context ctx = holder.itemView.getContext();
        int loadPct = Math.max(0, Math.min(100, (int) Math.round(t.loadPercent)));

        holder.binding.tvTransformerName.setText(t.name != null ? t.name : t.serialNumber);
        holder.binding.tvTransformerLoadPct.setText(ctx.getString(R.string.utility_transformer_load_fmt, loadPct));
        holder.binding.progressTransformerLoad.setProgressCompat(loadPct, true);

        int color = ContextCompat.getColor(
                ctx,
                loadPct >= 85 ? R.color.pg_status_critical
                        : (loadPct >= 65 ? R.color.pg_status_warning : R.color.pg_energy_primary)
        );
        holder.binding.tvTransformerLoadPct.setTextColor(color);
        holder.binding.progressTransformerLoad.setIndicatorColor(color);
        holder.binding.tvTransformerMeta.setText(String.format(
                Locale.US,
                "SN: %s · %.0f / %.0f kVA · %s",
                t.serialNumber != null ? t.serialNumber : "—",
                t.currentLoad,
                t.capacity,
                t.status != null ? t.status : "ACTIVE"
        ));
        holder.itemView.setOnClickListener(v -> listener.onTransformerClick(t));
    }

    @Override
    public int getItemCount() {
        return items.size();
    }

    static class ViewHolder extends RecyclerView.ViewHolder {
        final ItemTransformerBinding binding;

        ViewHolder(ItemTransformerBinding binding) {
            super(binding.getRoot());
            this.binding = binding;
        }
    }
}
