use std::collections::HashMap;

use crate::cache::AccessType;

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct TraceEntry {
    pub pc: u64,
    pub address: u64,
    pub access_type: AccessType,
    pub next_use_distance: usize,
}

impl TraceEntry {
    pub fn new(pc: u64, address: u64, access_type: AccessType) -> Self {
        Self {
            pc,
            address,
            access_type,
            next_use_distance: usize::MAX,
        }
    }
}

/// Annotates each trace entry with the forward distance to the next use
/// of the same address (`usize::MAX` if not reused).
pub fn calculate_next_use_distance(mut trace: Vec<TraceEntry>) -> Vec<TraceEntry> {
    annotate_next_use_distance_in_place(&mut trace);
    trace
}

pub fn annotate_next_use_distance_in_place(trace: &mut [TraceEntry]) {
    let mut next_seen_index: HashMap<u64, usize> = HashMap::new();

    for idx in (0..trace.len()).rev() {
        let address = trace[idx].address;
        trace[idx].next_use_distance = next_seen_index
            .get(&address)
            .map_or(usize::MAX, |next_idx| next_idx - idx);
        next_seen_index.insert(address, idx);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn next_use_distance_marks_reuse_and_never_reused() {
        let trace = vec![
            TraceEntry::new(0, 10, AccessType::Read),
            TraceEntry::new(1, 11, AccessType::Write),
            TraceEntry::new(2, 10, AccessType::Read),
            TraceEntry::new(3, 12, AccessType::Instruction),
            TraceEntry::new(4, 11, AccessType::Read),
        ];

        let annotated = calculate_next_use_distance(trace);
        assert_eq!(annotated[0].next_use_distance, 2);
        assert_eq!(annotated[1].next_use_distance, 3);
        assert_eq!(annotated[2].next_use_distance, usize::MAX);
        assert_eq!(annotated[3].next_use_distance, usize::MAX);
        assert_eq!(annotated[4].next_use_distance, usize::MAX);
    }
}
