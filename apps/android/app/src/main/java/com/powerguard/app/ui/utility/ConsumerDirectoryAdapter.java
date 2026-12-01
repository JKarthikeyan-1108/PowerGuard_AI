package com.powerguard.app.ui.utility;

import android.view.LayoutInflater;
import android.view.ViewGroup;

import androidx.annotation.NonNull;
import androidx.recyclerview.widget.RecyclerView;

import com.powerguard.app.data.models.UtilityModels;
import com.powerguard.app.databinding.ItemConsumerBinding;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public class ConsumerDirectoryAdapter extends RecyclerView.Adapter<ConsumerDirectoryAdapter.ViewHolder> {

    public interface OnConsumerClickListener {
        void onConsumerClick(@NonNull UtilityModels.ConsumerDirectoryItem item);
    }

    private final List<UtilityModels.ConsumerDirectoryItem> items = new ArrayList<>();
    private final OnConsumerClickListener listener;

    public ConsumerDirectoryAdapter(@NonNull OnConsumerClickListener listener) {
        this.listener = listener;
    }

    public void submitList(@NonNull List<UtilityModels.ConsumerDirectoryItem> newItems) {
        List<UtilityModels.ConsumerDirectoryItem> copy = new ArrayList<>(newItems);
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
        ItemConsumerBinding binding = ItemConsumerBinding.inflate(
                LayoutInflater.from(parent.getContext()), parent, false);
        return new ViewHolder(binding);
    }

    @Override
    public void onBindViewHolder(@NonNull ViewHolder holder, int position) {
        UtilityModels.ConsumerDirectoryItem c = items.get(position);
        String name = c.user != null ? c.user.getFullName() : "Consumer";
        holder.binding.tvConsumerName.setText(name);
        holder.binding.tvConsumerAccount.setText(c.accountNumber != null ? c.accountNumber : "—");
        int meterCount = c.meters != null ? c.meters.size() : 0;
        holder.binding.tvConsumerAddress.setText(String.format(
                Locale.US,
                "%s, %s · %s · %d meter(s)",
                c.address != null ? c.address : "—",
                c.city != null ? c.city : "",
                c.connectionType != null ? c.connectionType : "RESIDENTIAL",
                meterCount
        ));
        holder.itemView.setOnClickListener(v -> listener.onConsumerClick(c));
    }

    @Override
    public int getItemCount() {
        return items.size();
    }

    static class ViewHolder extends RecyclerView.ViewHolder {
        final ItemConsumerBinding binding;

        ViewHolder(ItemConsumerBinding binding) {
            super(binding.getRoot());
            this.binding = binding;
        }
    }
}
