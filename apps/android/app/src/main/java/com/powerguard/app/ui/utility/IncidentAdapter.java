package com.powerguard.app.ui.utility;

import android.content.Context;
import android.content.res.ColorStateList;
import android.view.LayoutInflater;
import android.view.ViewGroup;

import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;
import androidx.recyclerview.widget.RecyclerView;

import com.powerguard.app.R;
import com.powerguard.app.data.models.UtilityModels;
import com.powerguard.app.databinding.ItemIncidentBinding;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public class IncidentAdapter extends RecyclerView.Adapter<IncidentAdapter.ViewHolder> {

    public interface OnIncidentClickListener {
        void onIncidentClick(@NonNull UtilityModels.IncidentItem incident);
    }

    private final List<UtilityModels.IncidentItem> items = new ArrayList<>();
    private final OnIncidentClickListener listener;

    public IncidentAdapter(@NonNull OnIncidentClickListener listener) {
        this.listener = listener;
    }

    public void submitList(@NonNull List<UtilityModels.IncidentItem> newItems) {
        List<UtilityModels.IncidentItem> copy = new ArrayList<>(newItems);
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
        ItemIncidentBinding binding = ItemIncidentBinding.inflate(
                LayoutInflater.from(parent.getContext()), parent, false);
        return new ViewHolder(binding);
    }

    @Override
    public void onBindViewHolder(@NonNull ViewHolder holder, int position) {
        UtilityModels.IncidentItem item = items.get(position);
        Context ctx = holder.itemView.getContext();
        String priority = item.priority != null ? item.priority.toUpperCase(Locale.ROOT) : "MEDIUM";
        holder.binding.tvIncidentPriority.setText(priority);
        holder.binding.tvIncidentStatus.setText(item.status != null ? item.status : "OPEN");
        holder.binding.tvIncidentDate.setText(item.createdAt != null && item.createdAt.length() >= 10
                ? item.createdAt.substring(0, 10) : "");
        holder.binding.tvIncidentTitle.setText(item.title != null ? item.title : "Incident");
        holder.binding.tvIncidentDesc.setText(item.description != null ? item.description : "");

        boolean high = "CRITICAL".equals(priority) || "HIGH".equals(priority);
        holder.binding.tvIncidentPriority.setTextColor(ContextCompat.getColor(
                ctx, high ? R.color.pg_status_critical : R.color.pg_status_warning));
        holder.binding.tvIncidentPriority.setBackgroundTintList(ColorStateList.valueOf(ContextCompat.getColor(
                ctx, high ? R.color.pg_status_critical_bg : R.color.pg_status_warning_bg)));

        holder.itemView.setOnClickListener(v -> listener.onIncidentClick(item));
    }

    @Override
    public int getItemCount() {
        return items.size();
    }

    static class ViewHolder extends RecyclerView.ViewHolder {
        final ItemIncidentBinding binding;

        ViewHolder(ItemIncidentBinding binding) {
            super(binding.getRoot());
            this.binding = binding;
        }
    }
}
